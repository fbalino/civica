/**
 * Phase 5.6 — Pulse v2 query helpers.
 *
 * Reads the dimensional-delta + classified-event tables seeded in
 * Phase 5.5. All queries return shapes appropriate for both API
 * endpoints and server-component consumers.
 */

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { readerNameColumn } from "@/lib/db/reader-name";
import {
  jurisdictions,
  pulseDimensionalDeltaHistory,
  pulseEventsV2,
  pulsePipelineRuns,
  pulseScorePublicationPointers,
} from "@/lib/db/schema";
import { PULSE_DIMENSIONS, type PulseDimension } from "@/lib/pulse/v2/types";
import {
  missingInformationEnvironmentContext,
  type PulseInformationEnvironmentContext,
} from "@/lib/pulse/v2/press-freedom";
import {
  publicationOriginFor,
  type PulsePublicationOrigin,
} from "@/lib/pulse/v2/review-validation";
import {
  summarizePulseVersionSet,
  type PulseStageVersionEnvelope,
  type PulseVersionSetSummary,
} from "@/lib/pulse/v2/pipeline-version";
import type {
  PulseEvidenceAttributionSnapshot,
  PulseEvidencePublisherSnapshot,
  PulseEvidenceRetentionSnapshot,
  PulseEvidenceRightsSnapshot,
} from "@/lib/pulse/v2/evidence-identity";
import { loadPulseCountryPeriodObservability } from "@/lib/pulse/v2/observability-live";
import type { PulseCountryPeriodObservability } from "@/lib/pulse/v2/observability";
import {
  assertPulsePublishedDeltaRows,
  assertPulsePublishedEvidence,
  assertPulseScorePublication,
  pulsePublishedDeltaLineageStatus,
  withPulsePublicationLineageCoverage,
  type PulseDerivationLineageStatus,
  type PulseScorePublicationIdentity,
} from "@/lib/pulse/v2/publication-consistency";
import type { DerivationVersionEnvelope } from "@/lib/research/derivation-version";

export interface PulseRunIdentity {
  runId: string;
  versionKey: string;
  versions: PulseStageVersionEnvelope;
}

function pulseTimestampIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  const text = String(value ?? "");
  const parsed = new Date(
    /[zZ]|[+-]\d\d(?::?\d\d)?$/.test(text) ? text : `${text}Z`,
  );
  return Number.isNaN(parsed.getTime()) ? text : parsed.toISOString();
}

async function loadPulseRunMap(runIds: readonly string[]) {
  const ids = [...new Set(runIds.filter(Boolean))];
  const rows = ids.length
    ? await db
        .select({
          id: pulsePipelineRuns.id,
          versionKey: pulsePipelineRuns.versionKey,
          versions: pulsePipelineRuns.versions,
        })
        .from(pulsePipelineRuns)
        .where(inArray(pulsePipelineRuns.id, ids))
    : [];
  return new Map(
    rows.map((row) => [
      row.id,
      { runId: row.id, versionKey: row.versionKey, versions: row.versions },
    ]),
  );
}

function resultRows(result: unknown): Array<Record<string, unknown>> {
  return (Array.isArray(result)
    ? result
    : ((result as { rows?: unknown[] }).rows ?? [])) as Array<
    Record<string, unknown>
  >;
}

/** A row in the per-country dimensional-delta panel. */
export interface DimensionRow {
  dimension: PulseDimension;
  /** Null when no eligible published event supports this dimension now. */
  delta: number | null;
  contributingEventIds: string[];
  /** 0–2 current descriptive event records linked to the frozen event IDs. */
  drivingEvents: Array<{
    id: string;
    headline: string;
    eventDate: string;
    severityTier: string;
    severityValue: number;
    sources: string[];
  }>;
  /**
   * Evidence basis for judging whether this delta rests on thin ground.
   * Computed from current event context across the frozen contributing IDs.
   */
  evidence: {
    /** Number of contributing published events behind this delta. */
    nEvents: number;
    /** Highest corroboration confidence ([0,1]) among contributing events. */
    maxConfidence: number;
    /** Fewest distinct sources on any single contributing event. */
    minSources: number;
    /** Most distinct sources on any single contributing event. */
    maxSources: number;
    /** Every contributing event is backed by a single source. */
    allSingleSource: boolean;
  };
  /**
   * True when the delta rests on thin evidence and should read as a
   * provisional "limited signal" rather than an authoritative score:
   * one event, all single-source, or low max confidence.
   */
  limitedSignal: boolean;
  /**
   * Most accurate qualifier for the thinness trigger, or null when the
   * basis is adequate. "Single source" | "Single event" | "Low confidence".
   */
  limitedReason: string | null;
  /** Exact immutable score-stage run behind this stored output. */
  versionIdentity: PulseRunIdentity | null;
  /** Exact frozen row derivation, including explicit legacy input lineage. */
  derivationIdentity: {
    versionKey: string;
    versions: DerivationVersionEnvelope;
    lineageStatus: PulseDerivationLineageStatus;
  } | null;
}

export interface PulseV2ForCountry {
  jurisdiction: { id: string; slug: string; name: string; iso3: string | null };
  /** The single immutable score-stage publication selected for this request. */
  publication: PulseScorePublicationIdentity;
  dimensions: Record<PulseDimension, DimensionRow>;
  lastComputedAt: string | null;
  /** Total published events feeding the deltas. */
  totalEvents: number;
  /** Country-period observation and event-absence states. This never creates
   * a stability or country-quality judgment. */
  observability: PulseCountryPeriodObservability;
  /** Versioned information-environment context. Missing observations remain
   * missing and have no production weighting effect. */
  informationEnvironmentContext: PulseInformationEnvironmentContext;
  versionSet: PulseVersionSetSummary;
}

/**
 * Pull the current dimensional deltas for a country, plus the top
 * driving events per dimension. Returns null when the country isn't
 * found. When the country exists but has no eligible v2 event for a dimension,
 * returns `delta: null` so callers render non-observation rather than zero.
 */
export async function getPulseV2ForCountry(
  slug: string,
): Promise<PulseV2ForCountry | null> {
  const lower = slug.toLowerCase();

  const jurisdictionRows = await db
    .select({
      id: jurisdictions.id,
      slug: jurisdictions.slug,
      name: readerNameColumn,
      iso3: jurisdictions.iso3,
    })
    .from(jurisdictions)
    .where(sql`LOWER(${jurisdictions.slug}) = ${lower}`)
    .limit(1);

  const jurisdiction = jurisdictionRows[0];
  if (!jurisdiction) return null;
  // Resolve one publication pointer first, then read only immutable history
  // rows for that run. A later pointer flip cannot change this request's
  // selected run, so every returned dimension has one method/source identity.
  const [publicationRow] = await db
    .select({
      product: pulseScorePublicationPointers.product,
      computationRunId: pulseScorePublicationPointers.computationRunId,
      versionKey: pulseScorePublicationPointers.versionKey,
      scoreAsOf: pulseScorePublicationPointers.scoreAsOf,
      publishedAt: pulseScorePublicationPointers.publishedAt,
      runStatus: pulsePipelineRuns.status,
      runStage: pulsePipelineRuns.stage,
      runVersionKey: pulsePipelineRuns.versionKey,
      runVersions: pulsePipelineRuns.versions,
      runCompletedAt: pulsePipelineRuns.completedAt,
    })
    .from(pulseScorePublicationPointers)
    .innerJoin(
      pulsePipelineRuns,
      eq(
        pulseScorePublicationPointers.computationRunId,
        pulsePipelineRuns.id,
      ),
    )
    .where(eq(pulseScorePublicationPointers.product, "pulse_dimensions"))
    .limit(1);
  const publicationPointer = assertPulseScorePublication(publicationRow);

  // Validate the entire selected release, not only the requested country. A
  // malformed panel anywhere cannot hide behind a globally shared pointer or
  // produce misleading release-level lineage counts.
  const allDeltaRows = await db
    .select()
    .from(pulseDimensionalDeltaHistory)
    .where(
      eq(
        pulseDimensionalDeltaHistory.computationRunId,
        publicationPointer.versionIdentity.runId,
      ),
    );
  const releaseRowsByJurisdiction = new Map<
    string,
    typeof allDeltaRows
  >();
  for (const row of allDeltaRows) {
    const group = releaseRowsByJurisdiction.get(row.jurisdictionId) ?? [];
    group.push(row);
    releaseRowsByJurisdiction.set(row.jurisdictionId, group);
  }
  for (const rows of releaseRowsByJurisdiction.values()) {
    assertPulsePublishedDeltaRows(publicationPointer, rows);
  }
  const publication = withPulsePublicationLineageCoverage(
    publicationPointer,
    allDeltaRows,
  );
  const deltaRows = allDeltaRows.filter(
    (row) => row.jurisdictionId === jurisdiction.id,
  );
  const { runId, versionKey, versions } = publication.versionIdentity;
  const computationRuns = new Map<string, PulseRunIdentity>([
    [runId, { runId, versionKey, versions }],
  ]);

  // Evidence is selected by the frozen run's contributing IDs, never by the
  // current date or current publication flags. Later editorial changes can
  // create a new run but cannot rewrite the already-published score basis.
  const contributingEventIds = [
    ...new Set(deltaRows.flatMap((row) => row.contributingEventIds)),
  ];
  const eventRows = contributingEventIds.length
    ? await db
        .select({
          id: pulseEventsV2.id,
          jurisdictionId: pulseEventsV2.jurisdictionId,
          incidentId: pulseEventsV2.incidentId,
          dimension: pulseEventsV2.dimension,
          headline: pulseEventsV2.headline,
          eventDate: pulseEventsV2.eventDate,
          severityTier: pulseEventsV2.severityTier,
          severityValue: pulseEventsV2.severityValue,
          corroborationConfidence: pulseEventsV2.corroborationConfidence,
        })
        .from(pulseEventsV2)
        .where(inArray(pulseEventsV2.id, contributingEventIds))
        .orderBy(desc(sql`ABS(${pulseEventsV2.severityValue})`))
    : [];
  // Source map for quick attribution lookup
  const eventIds = eventRows.map((e) => e.id);
  const sourceMap = new Map<string, string[]>();
  if (eventIds.length) {
    const sourceRows = resultRows(await db.execute(sql`
      SELECT current_event.id AS event_id, ps.source_id
      FROM pulse_events_v2 current_event
      JOIN pulse_sources ps ON ps.event_id = current_event.id
      WHERE current_event.id IN ${eventIds}
      ORDER BY current_event.id, ps.source_id
    `));
    for (const row of sourceRows) {
      const eventId = String(row.event_id);
      const arr = sourceMap.get(eventId) ?? [];
      arr.push(String(row.source_id));
      sourceMap.set(eventId, arr);
    }
  }
  assertPulsePublishedEvidence(
    deltaRows,
    eventRows.map((event) => ({
      id: event.id,
      jurisdictionId: event.jurisdictionId,
      dimension: event.dimension,
      sourceIds: sourceMap.get(event.id) ?? [],
      headline: event.headline,
      eventDate: event.eventDate,
      severityTier: event.severityTier,
      severityValue: event.severityValue,
      corroborationConfidence: event.corroborationConfidence,
    })),
  );

  // Per-event lookups for the explicitly live evidence qualifiers. Both maps
  // are keyed only by the frozen publication's contributing event IDs.
  const confidenceByEvent = new Map<string, number>();
  const sourceCountByEvent = new Map<string, number>();
  for (const e of eventRows) {
    confidenceByEvent.set(e.id, e.corroborationConfidence ?? 0);
    sourceCountByEvent.set(e.id, new Set(sourceMap.get(e.id) ?? []).size);
  }

  // Build the dimensions object — zero-fill any missing dimension
  const dimensions = {} as Record<PulseDimension, DimensionRow>;
  let lastComputedAt: string | null = null;
  for (const dim of PULSE_DIMENSIONS) {
    const deltaRow = deltaRows.find((r) => r.dimension === dim);
    lastComputedAt = publication.completedAt;
    const driving = eventRows
      .filter((e) => e.dimension === dim)
      .slice(0, 2)
      .map((e) => ({
        id: e.id,
        headline: e.headline,
        eventDate: e.eventDate,
        severityTier: e.severityTier,
        severityValue: e.severityValue,
        sources: Array.from(new Set(sourceMap.get(e.id) ?? [])),
      }));

    // Contributor membership is frozen to the score run. Confidence and source
    // counts are current context and are labeled live in response metadata.
    const contributingIds = deltaRow?.contributingEventIds ?? [];
    const publishedContributing = contributingIds;
    const nEvents = publishedContributing.length;
    const confidences = publishedContributing.map(
      (id) => confidenceByEvent.get(id) ?? 0,
    );
    const sourceCounts = publishedContributing.map(
      (id) => sourceCountByEvent.get(id) ?? 0,
    );
    const maxConfidence = confidences.length ? Math.max(...confidences) : 0;
    const minSources = sourceCounts.length ? Math.min(...sourceCounts) : 0;
    const maxSources = sourceCounts.length ? Math.max(...sourceCounts) : 0;
    const allSingleSource = nEvents > 0 && maxSources <= 1;

    // Thinness triggers (per the methodology hedge): a single contributing
    // event, every event single-sourced, or low max confidence. Only a
    // delta that actually moved (|δ| ≥ 0.5) can read as a "limited" signal;
    // a flat dimension has its own treatment and needs no qualifier.
    const moved = nEvents > 0 && Math.abs(deltaRow?.deltaValue ?? 0) >= 0.5;
    const limitedSignal =
      moved &&
      nEvents > 0 &&
      (nEvents <= 1 || allSingleSource || maxConfidence < 0.4);

    // Pick the most accurate single qualifier for the trigger that fired.
    let limitedReason: string | null = null;
    if (limitedSignal) {
      if (nEvents <= 1) limitedReason = "Single event";
      else if (allSingleSource) limitedReason = "Single source";
      else limitedReason = "Low confidence";
    }

    dimensions[dim] = {
      dimension: dim,
      delta: nEvents > 0 && deltaRow ? deltaRow.deltaValue : null,
      contributingEventIds: contributingIds,
      drivingEvents: driving,
      evidence: {
        nEvents,
        maxConfidence,
        minSources,
        maxSources,
        allSingleSource,
      },
      limitedSignal,
      limitedReason,
      versionIdentity: deltaRow
        ? (computationRuns.get(deltaRow.computationRunId) ?? null)
        : null,
      derivationIdentity: deltaRow
        ? {
            versionKey: deltaRow.derivationVersionKey,
            versions: deltaRow.derivationVersions,
            lineageStatus: pulsePublishedDeltaLineageStatus(deltaRow),
          }
        : null,
    };
  }

  return {
    jurisdiction,
    publication,
    dimensions,
    lastComputedAt,
    totalEvents: eventRows.length,
    observability: await loadPulseCountryPeriodObservability({
      jurisdictionId: jurisdiction.id,
      qualifyingEvents: eventRows.length,
    }),
    informationEnvironmentContext: missingInformationEnvironmentContext(),
    versionSet: summarizePulseVersionSet(
      [...computationRuns.values()].map(({ versionKey, versions }) => ({
        versionKey,
        versions,
      })),
    ),
  };
}

/** Full event list for a country, with sources joined. */
export async function getPulseV2EventsForCountry(slug: string) {
  const lower = slug.toLowerCase();

  const jurisdictionRows = await db
    .select({
      id: jurisdictions.id,
      slug: jurisdictions.slug,
      name: readerNameColumn,
    })
    .from(jurisdictions)
    .where(sql`LOWER(${jurisdictions.slug}) = ${lower}`)
    .limit(1);

  const jurisdiction = jurisdictionRows[0];
  if (!jurisdiction) return null;

  const events = await db
    .select({
      id: pulseEventsV2.id,
      jurisdictionId: pulseEventsV2.jurisdictionId,
      eventDate: pulseEventsV2.eventDate,
      category: pulseEventsV2.category,
      dimension: pulseEventsV2.dimension,
      severityTier: pulseEventsV2.severityTier,
      severityValue: pulseEventsV2.severityValue,
      corroborationConfidence: pulseEventsV2.corroborationConfidence,
      classifierAgreement: pulseEventsV2.classifierAgreement,
      humanReviewed: pulseEventsV2.humanReviewed,
      published: pulseEventsV2.published,
      reviewStatus: pulseEventsV2.reviewStatus,
      headline: pulseEventsV2.headline,
      description: pulseEventsV2.description,
      classificationRunId: pulseEventsV2.classificationRunId,
      publicationRunId: pulseEventsV2.publicationRunId,
      corroborationRunId: pulseEventsV2.corroborationRunId,
    })
    .from(pulseEventsV2)
    .where(sql`
      ${pulseEventsV2.projectionStatus} = 'current'
      AND (
        ${pulseEventsV2.jurisdictionId} = ${jurisdiction.id}
        OR EXISTS (
        SELECT 1
        FROM pulse_event_jurisdictions pej
        JOIN pulse_event_decisions ped ON ped.decision_key = pej.decision_key
        WHERE pej.event_id = ${pulseEventsV2.id}
          AND pej.jurisdiction_id = ${jurisdiction.id}
          AND ped.actor->>'type' <> 'verifier'
          AND ped.decision_key = (
            SELECT latest.decision_key
            FROM pulse_event_decisions latest
            WHERE latest.event_id = ${pulseEventsV2.id}
              AND latest.kind = 'subject_attribution'
              AND latest.actor->>'type' <> 'verifier'
            ORDER BY latest.decided_at DESC, latest.created_at DESC
            LIMIT 1
          )
        )
      )
    `)
    .orderBy(desc(pulseEventsV2.eventDate));

  const eventIds = events.map((e) => e.id);
  const runMap = await loadPulseRunMap(
    events.flatMap((event) => [
      event.classificationRunId,
      event.publicationRunId ?? "",
      event.corroborationRunId ?? "",
    ]),
  );
  const sourceMap = new Map<
    string,
    Array<{
      sourceId: string;
      sourceType: string;
      sourceName: string;
      sourceUrl: string;
      evidenceIdentity: PulseEvidenceIdentityDetail;
    }>
  >();
  type PublicAttributionRow = {
    jurisdictionId: string;
    name: string;
    iso3: string | null;
    slug: string;
    role: "primary" | "affected";
    rationale: string;
    evidenceRefs: string[];
  };
  const attributionMap = new Map<
    string,
    {
      standing: "versioned" | "legacy_projection";
      attributionVersion: string;
      entityCatalogVersion: string;
      entityCatalogHash: string;
      aliasVersion: string;
      rows: PublicAttributionRow[];
    }
  >();
  if (eventIds.length) {
    const attributionRows = resultRows(
      await db.execute(sql`
        WITH latest AS (
          SELECT DISTINCT ON (event_id)
            event_id, decision_key
          FROM pulse_event_decisions
          WHERE event_id IN ${eventIds}
            AND kind = 'subject_attribution'
            AND actor->>'type' <> 'verifier'
          ORDER BY event_id, decided_at DESC, created_at DESC
        )
        SELECT
          pej.event_id,
          pej.jurisdiction_id,
          pej.role,
          pej.rationale,
          pej.evidence_refs,
          pej.attribution_version,
          pej.entity_catalog_version,
          pej.entity_catalog_hash,
          pej.alias_version,
          j.name,
          j.iso3,
          j.slug
        FROM latest
        JOIN pulse_event_jurisdictions pej
          ON pej.decision_key = latest.decision_key
        JOIN jurisdictions j ON j.id = pej.jurisdiction_id
        ORDER BY pej.event_id, CASE WHEN pej.role = 'primary' THEN 0 ELSE 1 END, j.iso3
      `),
    );
    for (const row of attributionRows) {
      const eventId = String(row.event_id);
      const current = attributionMap.get(eventId) ?? {
        standing:
          row.attribution_version === "pulse-jurisdiction-attribution/v2"
            ? "versioned" as const
            : "legacy_projection" as const,
        attributionVersion: String(row.attribution_version),
        entityCatalogVersion: String(row.entity_catalog_version),
        entityCatalogHash: String(row.entity_catalog_hash),
        aliasVersion: String(row.alias_version),
        rows: [],
      };
      current.rows.push({
        jurisdictionId: String(row.jurisdiction_id),
        name: String(row.name),
        iso3: row.iso3 == null ? null : String(row.iso3),
        slug: String(row.slug),
        role: row.role === "primary" ? "primary" : "affected",
        rationale: String(row.rationale),
        evidenceRefs: (row.evidence_refs as string[]) ?? [],
      });
      attributionMap.set(eventId, current);
    }

    const sourceRows = resultRows(await db.execute(sql`
      SELECT
        current_event.id AS event_id,
        ps.source_id,
        ps.source_type,
        ps.source_name,
        re.source_url,
        re.evidence_identity_key,
        re.evidence_content_hash,
        re.evidence_language,
        re.retrieved_at,
        re.evidence_publisher,
        re.evidence_attribution,
        re.evidence_rights,
        re.evidence_retention
      FROM pulse_events_v2 current_event
      JOIN pulse_events_v2 evidence_event
        ON evidence_event.incident_id = current_event.incident_id
      JOIN pulse_sources ps ON ps.event_id = evidence_event.id
      JOIN raw_events re ON re.id = ps.raw_event_id
      WHERE current_event.id IN ${eventIds}
      ORDER BY current_event.id, ps.source_type, ps.source_name, ps.raw_event_id
    `));
    for (const row of sourceRows) {
      const eventId = String(row.event_id);
      const arr = sourceMap.get(eventId) ?? [];
      arr.push({
        sourceId: String(row.source_id),
        sourceType: String(row.source_type),
        sourceName: String(row.source_name),
        sourceUrl: String(row.source_url),
        evidenceIdentity: {
          identityKey: String(row.evidence_identity_key),
          contentHash: String(row.evidence_content_hash),
          retrievedAt:
            row.retrieved_at instanceof Date
              ? row.retrieved_at.toISOString()
              : String(row.retrieved_at),
          language: String(row.evidence_language),
          publisher: row.evidence_publisher as PulseEvidenceIdentityDetail["publisher"],
          attribution: row.evidence_attribution as PulseEvidenceIdentityDetail["attribution"],
          rights: row.evidence_rights as PulseEvidenceIdentityDetail["rights"],
          retention: row.evidence_retention as PulseEvidenceIdentityDetail["retention"],
        },
      });
      sourceMap.set(eventId, arr);
    }
  }

  return {
    jurisdiction,
    events: events.map((e) => {
      const {
        jurisdictionId,
        classificationRunId,
        publicationRunId,
        corroborationRunId,
        ...publicEvent
      } = e;
      const attribution = attributionMap.get(e.id);
      const requested = attribution?.rows.find(
        (row) => row.jurisdictionId === jurisdiction.id,
      );
      const primaryRow =
        attribution?.rows.find((row) => row.role === "primary") ?? null;
      const primary = primaryRow
        ? { ...primaryRow, role: "primary" as const }
        : null;
      const requestedJurisdictionRole:
        | "primary"
        | "affected"
        | "unresolved" = requested?.role ?? "unresolved";
      return {
        ...publicEvent,
        // A deadlocked ensemble is stored in the current non-null schema with
        // category="none" and a compatibility dimension. Do not expose that
        // placeholder as a substantive Stability classification.
        dimension: e.category === "none" ? null : e.dimension,
        severityTier: e.category === "none" ? null : e.severityTier,
        severityValue: e.category === "none" ? null : e.severityValue,
        publicationOrigin: publicationOriginFor(e),
        subjectAttribution: attribution
          ? {
              standing: attribution.standing,
              attributionVersion: attribution.attributionVersion,
              entityCatalogVersion: attribution.entityCatalogVersion,
              entityCatalogHash: attribution.entityCatalogHash,
              aliasVersion: attribution.aliasVersion,
              requestedJurisdictionRole,
              primary,
              affected: attribution.rows
                .filter((row) => row.role === "affected")
                .map((row) => ({ ...row, role: "affected" as const })),
            }
          : {
              standing: "unresolved" as const,
              attributionVersion: null,
              entityCatalogVersion: null,
              entityCatalogHash: null,
              aliasVersion: null,
              requestedJurisdictionRole:
                jurisdictionId === jurisdiction.id ? "unresolved" as const : "unresolved" as const,
              primary: null,
              affected: [],
            },
        versionIdentity: {
          classification: runMap.get(classificationRunId) ?? null,
          publication: publicationRunId
            ? (runMap.get(publicationRunId) ?? null)
            : null,
          corroboration: corroborationRunId
            ? (runMap.get(corroborationRunId) ?? null)
            : null,
        },
        sources: sourceMap.get(e.id) ?? [],
      };
    }),
    versionSet: summarizePulseVersionSet(
      events
        .map(({ classificationRunId }) => runMap.get(classificationRunId))
        .filter((row): row is PulseRunIdentity => Boolean(row))
        .map(({ versionKey, versions }) => ({ versionKey, versions })),
    ),
  };
}

export interface PulseV2ChangelogFilters {
  country?: string;
  dimension?: PulseDimension;
  severityTier?: string;
  sinceDate?: string;
  /** Database-relative lookback, avoiding render-clock-derived dates. */
  withinDays?: number;
  /** Restrict to rows that can feed the current experimental-delta window. */
  deltaEligibleOnly?: boolean;
  publishedOnly?: boolean;
  limit?: number;
  offset?: number;
}

export interface PulseV2ClassifierRun {
  run: number;
  temp: number;
  model?: string;
  /** Vendor engine that produced the run (ensemble rows; absent on legacy). */
  provider?: string;
  /** Stored-run derivation metadata; absent on retained legacy evidence. */
  role?: "classify" | "verify";
  promptVersion?: string;
  methodVersion?: string;
  configurationHash?: string;
  configuredEngineCount?: number;
  category: string;
  dimension: string;
  severityTier: string;
  severityValue: number;
  /** Verify-pass verdict on the verify row (absent on classify/legacy rows). */
  confidence?: "high" | "medium" | "low";
  rationale: string;
}

export interface PulseV2SourceDetail {
  sourceId: string;
  sourceName: string;
  sourceType: string;
  sourceUrl: string;
  evidenceIdentity: PulseEvidenceIdentityDetail;
}

export interface PulseEvidenceIdentityDetail {
  identityKey: string;
  contentHash: string;
  retrievedAt: string;
  language: string;
  publisher: PulseEvidencePublisherSnapshot;
  attribution: PulseEvidenceAttributionSnapshot;
  rights: PulseEvidenceRightsSnapshot;
  retention: PulseEvidenceRetentionSnapshot;
}

export interface PulseV2ChangelogRow {
  id: string;
  eventDate: string;
  country: { slug: string; name: string };
  category: string;
  dimension: string;
  severityTier: string | null;
  severityValue: number | null;
  classifierAgreement: string;
  classifierRuns: PulseV2ClassifierRun[];
  corroborationConfidence: number;
  /** True when a historical row retains the old unversioned scalar. The
   * value is deliberately not exposed as current context. */
  legacyInformationContextPresent: boolean;
  humanReviewed: boolean;
  publicationOrigin: PulsePublicationOrigin;
  published: boolean;
  reviewStatus: string;
  headline: string;
  description: string;
  aiSummary: string | null;
  /** Distinct source ids (compat with existing callers). */
  sources: string[];
  /** Full source attribution rows (name, type, url). */
  sourceDetail: PulseV2SourceDetail[];
  versionIdentity: {
    classification: PulseRunIdentity | null;
    publication: PulseRunIdentity | null;
    corroboration: PulseRunIdentity | null;
  };
}

/** Paginated global changelog. Optional filters narrow the feed. */
export async function getPulseV2Changelog(
  filters: PulseV2ChangelogFilters = {},
): Promise<{
  rows: PulseV2ChangelogRow[];
  hasMore: boolean;
  versionSet: PulseVersionSetSummary;
}> {
  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 2500);
  const offset = Math.max(filters.offset ?? 0, 0);

  // Build a SQL WHERE list
  const wheres: ReturnType<typeof sql>[] = [
    sql`p.projection_status = 'current'`,
  ];
  if (filters.country) {
    wheres.push(sql`LOWER(j.slug) = ${filters.country.toLowerCase()}`);
  }
  if (filters.dimension) {
    wheres.push(
      sql`p.dimension = ${filters.dimension} AND p.category <> 'none'`,
    );
  }
  if (filters.severityTier) {
    wheres.push(
      sql`p.severity_tier = ${filters.severityTier} AND p.category <> 'none'`,
    );
  }
  if (filters.sinceDate) {
    wheres.push(sql`p.event_date >= ${filters.sinceDate}`);
  }
  if (filters.withinDays && filters.withinDays > 0) {
    const days = Math.min(Math.floor(filters.withinDays), 3650);
    wheres.push(
      sql`p.event_date >= CURRENT_DATE - (${days} * INTERVAL '1 day')`,
    );
    wheres.push(sql`p.event_date <= CURRENT_DATE`);
  }
  if (filters.deltaEligibleOnly) {
    wheres.push(sql`p.published = true`);
    wheres.push(sql`p.review_status IN ('approved', 'edited')`);
    wheres.push(sql`p.category <> 'none'`);
  }
  if (filters.publishedOnly) {
    wheres.push(sql`p.published = true`);
  }

  const whereClause =
    wheres.length === 0 ? sql`TRUE` : sql.join(wheres, sql` AND `);

  const rowsResult = await db.execute(sql`
    SELECT
      p.id,
      p.event_date,
      j.slug AS country_slug,
      j.name AS country_name,
      p.category,
      p.dimension,
      p.severity_tier,
      p.severity_value,
      p.classifier_agreement,
      p.classifier_runs,
      p.corroboration_confidence,
      p.press_freedom_score_at_classification,
      p.human_reviewed,
      p.published,
      p.review_status,
      p.headline,
      p.description,
      p.ai_summary,
      p.classification_run_id,
      p.publication_run_id,
      p.corroboration_run_id,
      ARRAY(
        SELECT DISTINCT ps.source_id
        FROM pulse_sources ps
        JOIN pulse_events_v2 source_event ON source_event.id = ps.event_id
        WHERE source_event.incident_id = p.incident_id
      ) AS source_ids,
      COALESCE(
        (SELECT json_agg(
          json_build_object(
            'sourceId', ps.source_id,
            'sourceName', ps.source_name,
            'sourceType', ps.source_type,
            'sourceUrl', re.source_url,
            'evidenceIdentity', json_build_object(
              'identityKey', re.evidence_identity_key,
              'contentHash', re.evidence_content_hash,
              'retrievedAt', re.retrieved_at,
              'language', re.evidence_language,
              'publisher', re.evidence_publisher,
              'attribution', re.evidence_attribution,
              'rights', re.evidence_rights,
              'retention', re.evidence_retention
            )
          ) ORDER BY ps.source_type, ps.source_name
        )
          FROM pulse_sources ps
          JOIN pulse_events_v2 source_event ON source_event.id = ps.event_id
          JOIN raw_events re ON re.id = ps.raw_event_id
          WHERE source_event.incident_id = p.incident_id),
        '[]'::json
      ) AS source_detail
    FROM pulse_events_v2 p
    JOIN jurisdictions j ON j.id = p.jurisdiction_id
    WHERE ${whereClause}
    ORDER BY p.event_date DESC, p.created_at DESC
    LIMIT ${limit + 1}
    OFFSET ${offset}
  `);

  const raw = ((rowsResult as unknown as { rows?: unknown[] }).rows ??
    rowsResult) as Array<Record<string, unknown>>;

  const hasMore = raw.length > limit;
  const trimmed = hasMore ? raw.slice(0, limit) : raw;
  const runMap = await loadPulseRunMap(
    trimmed.flatMap((row) => [
      String(row.classification_run_id ?? ""),
      String(row.publication_run_id ?? ""),
      String(row.corroboration_run_id ?? ""),
    ]),
  );

  const rows: PulseV2ChangelogRow[] = trimmed.map((r) => {
    const rawRuns = r.classifier_runs;
    const runs: PulseV2ClassifierRun[] = Array.isArray(rawRuns)
      ? (rawRuns as Array<Record<string, unknown>>).map((rr) => ({
          run: Number(rr.run ?? 0),
          temp: Number(rr.temp ?? 0),
          model: rr.model ? String(rr.model) : undefined,
          provider: rr.provider ? String(rr.provider) : undefined,
          category: String(rr.category ?? ""),
          dimension: String(rr.dimension ?? ""),
          severityTier: String(rr.severityTier ?? rr.severity_tier ?? ""),
          severityValue: Number(rr.severityValue ?? rr.severity_value ?? 0),
          confidence:
            rr.confidence === "high" ||
            rr.confidence === "medium" ||
            rr.confidence === "low"
              ? rr.confidence
              : undefined,
          rationale: String(rr.rationale ?? ""),
        }))
      : [];

    const rawDetail = r.source_detail;
    const sourceDetail: PulseV2SourceDetail[] = Array.isArray(rawDetail)
      ? (rawDetail as Array<Record<string, unknown>>).map((s) => {
          const evidence = (s.evidenceIdentity ??
            s.evidence_identity ??
            {}) as Record<string, unknown>;
          return {
            sourceId: String(s.sourceId ?? s.source_id ?? ""),
            sourceName: String(s.sourceName ?? s.source_name ?? ""),
            sourceType: String(s.sourceType ?? s.source_type ?? ""),
            sourceUrl: String(s.sourceUrl ?? s.source_url ?? ""),
            evidenceIdentity: {
              identityKey: String(evidence.identityKey ?? ""),
              contentHash: String(evidence.contentHash ?? ""),
              retrievedAt: pulseTimestampIso(evidence.retrievedAt),
              language: String(evidence.language ?? "und"),
              publisher: evidence.publisher as PulseEvidencePublisherSnapshot,
              attribution:
                evidence.attribution as PulseEvidenceAttributionSnapshot,
              rights: evidence.rights as PulseEvidenceRightsSnapshot,
              retention: evidence.retention as PulseEvidenceRetentionSnapshot,
            },
          };
        })
      : [];

    const rsfRaw = r.press_freedom_score_at_classification;
    const legacyInformationContextPresent =
      rsfRaw !== null && rsfRaw !== undefined;

    const category = String(r.category);
    const published = Boolean(r.published);
    const humanReviewed = Boolean(r.human_reviewed);
    return {
      id: String(r.id),
      eventDate: String(r.event_date),
      country: {
        slug: String(r.country_slug),
        name: String(r.country_name),
      },
      category,
      dimension: category === "none" ? "unresolved" : String(r.dimension),
      severityTier: category === "none" ? null : String(r.severity_tier),
      severityValue: category === "none" ? null : Number(r.severity_value),
      classifierAgreement: String(r.classifier_agreement),
      classifierRuns: runs,
      corroborationConfidence: Number(r.corroboration_confidence),
      legacyInformationContextPresent,
      humanReviewed,
      publicationOrigin: publicationOriginFor({
        published,
        humanReviewed,
        reviewStatus: String(r.review_status),
      }),
      published,
      reviewStatus: String(r.review_status),
      headline: String(r.headline),
      description: String(r.description),
      aiSummary: r.ai_summary ? String(r.ai_summary) : null,
      sources: Array.isArray(r.source_ids) ? (r.source_ids as string[]) : [],
      sourceDetail,
      versionIdentity: {
        classification:
          runMap.get(String(r.classification_run_id ?? "")) ?? null,
        publication: runMap.get(String(r.publication_run_id ?? "")) ?? null,
        corroboration: runMap.get(String(r.corroboration_run_id ?? "")) ?? null,
      },
    };
  });

  return {
    rows,
    hasMore,
    versionSet: summarizePulseVersionSet(
      [...runMap.values()]
        .filter(({ versions }) => versions.stage === "classify")
        .map(({ versionKey, versions }) => ({ versionKey, versions })),
    ),
  };
}
