/**
 * Shared numeric Factbook reconciliation ETL runner (`runFactbookSync`).
 *
 * Centralizes the 8-step numeric sync lifecycle shared across the 17 numeric
 * production adapters (plausibility envelope check, canonical ISO3 + XKX->XKS
 * alias lookup, `fact_snapshots` payload dedup, atomic `country_facts` +
 * `atlas_entity_change_history` write, required-subfeed accounting, resolver
 * dispute persistence, aggregate-success `sources.last_sync_at` stamping via
 * `markSourcesSynced`, and timing/summary assembly).
 */
import { isDeepStrictEqual } from "node:util";
import { eq, sql } from "drizzle-orm";

import { db as defaultDb } from "@/lib/db";
import { markSourcesSynced } from "@/lib/db/source-freshness";
import { countryFacts, factSnapshots, jurisdictions, sources } from "@/lib/db/schema";
import { resultRows } from "@/lib/db/rows";
import {
  resolveAtlasReleaseId,
  routineCountryFactHistory,
  upsertCountryFactWithHistory,
  type CountryFactHistoryWriter,
} from "@/lib/factbook/country-fact-history-writer";
import { checkFactEnvelope } from "@/lib/factbook/numeric-validation";
import {
  parseUtcTimestampMs,
  shouldRenewRetrievedAt,
} from "@/lib/factbook/retrieval-freshness";
import { buildJurisdictionIso3Lookup } from "@/lib/jurisdictions/aliases";
import { followUpCutoffAtMs } from "@/lib/net/publisher-fetch";
import {
  persistProposedDisputes,
  type PersistDisputeSummary,
} from "./dispute-persistence";
import { getFactKey, type FactKeyDefinition } from "./fact-keys";
import {
  markExternalSourceSyncedAfterAggregateSuccess,
  payloadHash,
  recordRequiredSubfeedOutcome,
} from "./_sync-common";

type Db = typeof defaultDb;

export interface NumericSyncJurisdiction {
  id: string;
  slug: string;
  iso3: string | null;
}

export interface NumericSyncSingleJurisdiction extends NumericSyncJurisdiction {
  iso2: string | null;
}

export interface NumericSyncBaseOptions {
  /** When true, no DB writes — just exercise fetch + filter + log. */
  dryRun?: boolean;
  /** Optional progress callback for streaming logs. */
  onProgress?: (line: string) => void;
  /** Deterministic fixture seams; production callers omit these. */
  persistDisputes?: typeof persistProposedDisputes;
  markSynced?: typeof markSourcesSynced;
  atlasReleaseId?: string;
  writeFact?: CountryFactHistoryWriter;
  /** Clock override for deterministic retrieval-renewal tests. */
  now?: () => Date;
}

export interface NumericSyncResultBase {
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  totalWritten: number;
  disputes: PersistDisputeSummary | null;
  errors: string[];
  dryRun: boolean;
}

export type NumericSyncExtra<TSummary extends NumericSyncResultBase> = Omit<
  TSummary,
  keyof NumericSyncResultBase
>;

export interface BaseIndicatorCounters {
  factKey: string;
  jurisdictions_with_value: number;
  written: number;
  skipped_no_jurisdiction: number;
  rejected_envelope: number;
  rejected_no_value: number;
}

export interface StandardIndicatorCounters extends BaseIndicatorCounters {
  observations: number;
  skipped_no_iso3: number;
}

export function createBaseIndicatorCounters(
  factKey: string,
): BaseIndicatorCounters {
  return {
    factKey,
    jurisdictions_with_value: 0,
    written: 0,
    skipped_no_jurisdiction: 0,
    rejected_envelope: 0,
    rejected_no_value: 0,
  };
}

export function createStandardIndicatorCounters(
  factKey: string,
): StandardIndicatorCounters {
  return {
    ...createBaseIndicatorCounters(factKey),
    observations: 0,
    skipped_no_iso3: 0,
  };
}

export function countersMapToRecord<T extends { factKey: string }>(
  counters: ReadonlyMap<string, T>,
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const counter of counters.values()) {
    out[counter.factKey] = counter;
  }
  return out;
}

/**
 * Single definition of `"projected"` across numeric reconcile adapters:
 * an observation is `"projected"` iff its reference year is strictly greater
 * than the current UTC calendar year, and `"measured"` otherwise.
 */
export function classifyObservationValueType(
  factYear: number | null,
  now: Date = new Date(),
): "measured" | "projected" {
  if (
    factYear !== null &&
    Number.isFinite(factYear) &&
    factYear > now.getUTCFullYear()
  ) {
    return "projected";
  }
  return "measured";
}

export interface EmitMultiCountryObservationsInput<
  TJurisdiction extends NumericSyncJurisdiction,
  TObs,
  TCounter extends BaseIndicatorCounters,
> {
  factKey: string;
  factKeyDef: FactKeyDefinition;
  observations: Iterable<readonly [string, TObs]>;
  byCode: ReadonlyMap<string, TJurisdiction>;
  counter: TCounter;
  getRawValue: (obs: TObs) => number;
  valueTransform?: (value: number) => number;
  getFactYear: (obs: TObs) => number | null;
  sourceUrl: string | null;
  upstreamVintageLabel: string | null;
  getUpstreamRef: (
    jurisdiction: TJurisdiction,
    obs: TObs,
    factYear: number | null,
  ) => string;
  buildUpstreamPayload: (args: {
    jurisdiction: TJurisdiction;
    obs: TObs;
    factYear: number | null;
    numericValue: number;
  }) => object;
  buildReferences: (args: {
    jurisdiction: TJurisdiction;
    obs: TObs;
  }) => unknown[];
  getValueType?: (
    factYear: number | null,
    obs: TObs,
  ) => "measured" | "projected" | undefined;
  onAccepted?: (args: {
    jurisdiction: TJurisdiction;
    obs: TObs;
    factYear: number | null;
    numericValue: number;
    valueType: "measured" | "projected" | undefined;
  }) => void;
  getDryLogLine?: (args: {
    jurisdiction: TJurisdiction;
    obs: TObs;
    factYear: number | null;
    numericValue: number;
    valueType: "measured" | "projected" | undefined;
  }) => string;
}

/**
 * Shared emission loop for multi-country numeric reconcile adapters:
 * jurisdiction lookup, value transform, plausibility envelope, annual `asOf`,
 * optional UTC projection tagging, SHA-256 payload hashing, and snapshot+fact
 * persistence through `ctx.writeObservation`.
 */
export async function emitMultiCountryObservations<
  TJurisdiction extends NumericSyncJurisdiction,
  TObs,
  TCounter extends BaseIndicatorCounters,
>(
  ctx: Pick<FactbookSyncContext, "isWithinEnvelope" | "writeObservation">,
  input: EmitMultiCountryObservationsInput<TJurisdiction, TObs, TCounter>,
): Promise<void> {
  const transform = input.valueTransform ?? ((v: number) => v);
  for (const [code, obs] of input.observations) {
    const jurisdiction = input.byCode.get(code);
    if (!jurisdiction) {
      input.counter.skipped_no_jurisdiction += 1;
      continue;
    }

    const numericValue = transform(input.getRawValue(obs));
    if (!ctx.isWithinEnvelope(input.factKeyDef, numericValue)) {
      input.counter.rejected_envelope += 1;
      continue;
    }

    const rawYear = input.getFactYear(obs);
    const factYear =
      rawYear !== null && Number.isFinite(rawYear) ? rawYear : null;
    const asOf = factYear !== null ? `${factYear}-01-01` : null;
    const valueType = input.getValueType
      ? input.getValueType(factYear, obs)
      : undefined;

    input.onAccepted?.({
      jurisdiction,
      obs,
      factYear,
      numericValue,
      valueType,
    });

    const upstreamPayload = input.buildUpstreamPayload({
      jurisdiction,
      obs,
      factYear,
      numericValue,
    });
    const hash = payloadHash(upstreamPayload);
    const referencesPayload = input.buildReferences({ jurisdiction, obs });

    const wrote = await ctx.writeObservation({
      jurisdictionId: jurisdiction.id,
      jurisdictionSlug: jurisdiction.slug,
      factKey: input.factKey,
      factKeyDef: input.factKeyDef,
      sourceUrl: input.sourceUrl,
      upstreamRef: input.getUpstreamRef(jurisdiction, obs, factYear),
      upstreamVintageLabel: input.upstreamVintageLabel,
      upstreamPayload,
      hash,
      referencesPayload,
      numericValue,
      factYear,
      asOf,
      ...(valueType !== undefined ? { valueType } : {}),
      ...(input.getDryLogLine
        ? {
            dryLogLine: input.getDryLogLine({
              jurisdiction,
              obs,
              factYear,
              numericValue,
              valueType,
            }),
          }
        : {}),
    });
    if (wrote) input.counter.written += 1;
  }
}

export interface FactbookObservationWriteInput {
  jurisdictionId: string;
  jurisdictionSlug: string;
  factKey: string;
  factKeyDef: FactKeyDefinition;
  sourceUrl: string | null;
  upstreamRef: string;
  upstreamVintageLabel: string | null;
  upstreamPayload: object;
  hash: string;
  referencesPayload: unknown[];
  numericValue: number | null;
  factValue?: string;
  factYear: number | null;
  asOf: string | null;
  valueJson?: unknown;
  sourceNote?: string | null;
  valueType?: "measured" | "projected";
  growthMethodology?: string | null;
  dryLogLine?: string;
}

/**
 * Plausibility envelope guard per methodology §3.6 (R.1.1 percent fallback):
 * explicit `min`/`max` override the generic `[-1, 101]` percent bounds so
 * legitimate negative growth or >100% inflation rates survive, while percent
 * keys missing an explicit bound remain capped at `[-1, 101]`.
 */
export function isWithinFactEnvelope(
  def: FactKeyDefinition,
  numericValue: number,
): boolean {
  return checkFactEnvelope(def, numericValue).accepted;
}

/**
 * Load all ISO3-coded jurisdictions (or index an injected test list) into a
 * case-insensitive O(1) lookup that also resolves external aliases (`XKX -> XKS`).
 */
export async function loadIso3Jurisdictions<
  T extends NumericSyncJurisdiction = NumericSyncJurisdiction,
>(
  db: Db,
  provided?: T[],
): Promise<{ jurisdictions: T[]; byIso3: Map<string, T> }> {
  const rows =
    provided ??
    ((await db
      .select({
        id: jurisdictions.id,
        slug: jurisdictions.slug,
        iso3: jurisdictions.iso3,
      })
      .from(jurisdictions)
      .where(sql`${jurisdictions.iso3} IS NOT NULL`)) as T[]);
  return {
    jurisdictions: rows,
    byIso3: buildJurisdictionIso3Lookup(rows),
  };
}

/**
 * Resolve one jurisdiction by ISO2 or ISO3 (for NSO single-country adapters)
 * with test-fixture override support.
 */
export async function loadSingleJurisdiction<
  T extends NumericSyncSingleJurisdiction = NumericSyncSingleJurisdiction,
>(
  db: Db,
  code: string,
  provided?: T,
  by: "iso2" | "iso3" = "iso2",
): Promise<T | null> {
  if (provided) return provided;
  const rows = (await db
    .select({
      id: jurisdictions.id,
      slug: jurisdictions.slug,
      iso2: jurisdictions.iso2,
      iso3: jurisdictions.iso3,
    })
    .from(jurisdictions)
    .where(eq(by === "iso3" ? jurisdictions.iso3 : jurisdictions.iso2, code))) as T[];
  return rows[0] ?? null;
}

export interface FactbookSyncContext {
  db: Db;
  sourceId: string;
  dryRun: boolean;
  log: (line: string) => void;
  errors: string[];
  atlasReleaseId: string | undefined;
  writeFact: CountryFactHistoryWriter;
  /** Resolve a registered fact key, recording a registry mismatch if absent. */
  resolveFactKey: (factKey: string, sourceLabel: string) => FactKeyDefinition | null;
  /** Check plausibility envelope (`isWithinFactEnvelope`). */
  isWithinEnvelope: typeof isWithinFactEnvelope;
  /** Persist a snapshot-deduped fact observation (or simulate in `dryRun`). */
  writeObservation: (input: FactbookObservationWriteInput) => Promise<boolean>;
  /** Assert a required subfeed produced >= 1 row. */
  recordSubfeed: (source: string, target: string, rowsWritten: number) => boolean;
  /** Increment written count manually when an adapter performs custom writes. */
  markTouched: (jurisdictionId: string, factKey: string, written?: boolean) => void;
  /** Current UTC calendar year derived from the run clock (`options.now`). */
  readonly currentUtcYear: number;
  /** Run clock instant for UTC-year projection checks. */
  readonly runDate: Date;
  readonly totalWritten: number;
}

class SyncEarlyReturn<TExtra> extends Error {
  constructor(public readonly extra: TExtra) {
    super("Factbook sync aborted early");
  }
}

export interface RunFactbookSyncParams<TExtra extends object> {
  sourceId: string | string[];
  /** Primary `fact_snapshots.sourceId` written for rows in this run. */
  snapshotSourceId?: string;
  db: Db;
  options: NumericSyncBaseOptions;
  /**
   * Adapter-specific fetch, transform, and per-indicator emission loop.
   * Return extra summary fields (e.g. `{ jurisdictionsInScope, countersByFactKey }`),
   * or call `earlyExit(extra)` to return immediately before disputes/freshness.
   */
  execute: (
    ctx: FactbookSyncContext & { earlyExit: (extra: TExtra) => never },
  ) => Promise<TExtra>;
}

interface ExistingFactRecord {
  jurisdictionId: string;
  factKey: string;
  factGroup: string;
  category: string;
  sourceUrl: string | null;
  references: unknown;
  sourceHash: string | null;
  factValue: string | null;
  factValueNumeric: number | null;
  factUnit: string | null;
  factYear: number | null;
  valueJson: unknown;
  valueStatus: string;
  valueStatusReason: string | null;
  asOf: string | Date | null;
  dataVintageYear: number | null;
  retrievedAt: Date | string | null;
  upstreamVintageLabel: string | null;
  methodologyVersion: string;
  snapshotId: string | null;
  sourceNote: string | null;
  valueType: string;
  growthMethodology: string | null;
  sourceLastSyncAt: Date | string | null;
}

function hasPendingDisputePersistence(existing: ExistingFactRecord): boolean {
  const retrievedMs = parseUtcTimestampMs(existing.retrievedAt);
  if (retrievedMs === null) return false;
  const lastSyncMs = parseUtcTimestampMs(existing.sourceLastSyncAt);
  return lastSyncMs === null || retrievedMs > lastSyncMs;
}

function normalizeDateString(value: string | Date | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function numericMatchesReal(
  stored: number | string | null | undefined,
  incoming: number | null | undefined,
): boolean {
  if (stored == null && incoming == null) return true;
  if (stored == null || incoming == null) return false;
  const storedNum = typeof stored === "number" ? stored : Number(stored);
  if (!Number.isFinite(storedNum) || !Number.isFinite(incoming)) return false;
  return Math.fround(storedNum) === Math.fround(incoming);
}

function observationMatchesExisting(
  existing: ExistingFactRecord,
  input: FactbookObservationWriteInput,
): boolean {
  const incomingValue = input.factValue ?? String(input.numericValue ?? "");
  const incomingValueType = input.valueType ?? "measured";
  const incomingGrowthMethodology = input.growthMethodology ?? null;
  return (
    existing.sourceHash === input.hash &&
    existing.factGroup === input.factKeyDef.group &&
    existing.category === input.factKeyDef.category &&
    (existing.sourceUrl ?? null) === (input.sourceUrl ?? null) &&
    existing.factValue === incomingValue &&
    numericMatchesReal(existing.factValueNumeric, input.numericValue) &&
    (existing.factUnit ?? null) === (input.factKeyDef.unit ?? null) &&
    (existing.factYear ?? null) === (input.factYear ?? null) &&
    existing.valueStatus === "observed" &&
    existing.valueStatusReason === null &&
    normalizeDateString(existing.asOf) === normalizeDateString(input.asOf) &&
    existing.dataVintageYear === null &&
    (existing.upstreamVintageLabel ?? null) === (input.upstreamVintageLabel ?? null) &&
    existing.methodologyVersion === "v0.1-beta" &&
    (existing.sourceNote ?? null) === (input.sourceNote ?? null) &&
    existing.valueType === incomingValueType &&
    (existing.growthMethodology ?? null) === incomingGrowthMethodology &&
    isDeepStrictEqual(existing.references ?? null, input.referencesPayload ?? null) &&
    isDeepStrictEqual(existing.valueJson ?? null, input.valueJson ?? null)
  );
}

async function preloadExistingFactsForSource(
  db: Db,
  sourceId: string,
): Promise<Map<string, ExistingFactRecord>> {
  const map = new Map<string, ExistingFactRecord>();
  const fromQuery = db
    .select({
      jurisdictionId: countryFacts.jurisdictionId,
      factKey: countryFacts.factKey,
      factGroup: countryFacts.factGroup,
      category: countryFacts.category,
      sourceUrl: countryFacts.sourceUrl,
      references: countryFacts.references,
      sourceHash: countryFacts.sourceHash,
      factValue: countryFacts.factValue,
      factValueNumeric: countryFacts.factValueNumeric,
      factUnit: countryFacts.factUnit,
      factYear: countryFacts.factYear,
      valueJson: countryFacts.valueJson,
      valueStatus: countryFacts.valueStatus,
      valueStatusReason: countryFacts.valueStatusReason,
      asOf: countryFacts.asOf,
      dataVintageYear: countryFacts.dataVintageYear,
      retrievedAt: countryFacts.retrievedAt,
      upstreamVintageLabel: countryFacts.upstreamVintageLabel,
      methodologyVersion: countryFacts.methodologyVersion,
      snapshotId: countryFacts.snapshotId,
      sourceNote: countryFacts.sourceNote,
      valueType: countryFacts.valueType,
      growthMethodology: countryFacts.growthMethodology,
      sourceLastSyncAt: sources.lastSyncAt,
    })
    .from(countryFacts);

  // Minimal unit-test DB mocks implement only `.select().from().where().limit()`.
  if (
    !fromQuery ||
    typeof (fromQuery as { leftJoin?: unknown }).leftJoin !== "function"
  ) {
    return map;
  }

  const query = fromQuery
    .leftJoin(sources, eq(sources.id, countryFacts.sourceId))
    .where(eq(countryFacts.sourceId, sourceId));

  if (!query || typeof (query as PromiseLike<unknown>).then !== "function") {
    return map;
  }
  const rows = (await query) as ExistingFactRecord[];
  for (const row of rows) {
    map.set(`${row.jurisdictionId}|${row.factKey}`, row);
  }
  return map;
}

async function upsertFactSnapshotId(
  db: Db,
  primarySourceId: string,
  input: FactbookObservationWriteInput,
): Promise<string> {
  if (typeof (db as { execute?: unknown }).execute === "function") {
    const result = await db.execute(sql`
      WITH inserted AS (
        INSERT INTO fact_snapshots (
          source_id,
          upstream_ref,
          payload_hash,
          payload,
          upstream_vintage_label
        )
        VALUES (
          ${primarySourceId},
          ${input.upstreamRef},
          ${input.hash},
          ${JSON.stringify(input.upstreamPayload)}::jsonb,
          ${input.upstreamVintageLabel}
        )
        ON CONFLICT (source_id, payload_hash) DO NOTHING
        RETURNING id
      )
      SELECT id FROM inserted
      UNION ALL
      SELECT id FROM fact_snapshots
      WHERE source_id = ${primarySourceId}
        AND payload_hash = ${input.hash}
      LIMIT 1
    `);
    const rows = resultRows(result) as Array<{ id?: string | null }>;
    if (rows[0]?.id) return rows[0].id;

    // Under READ COMMITTED MVCC, if a concurrent import committed the same
    // (source_id, payload_hash) after this statement's snapshot began, the
    // ON CONFLICT DO NOTHING inserts nothing AND the UNION ALL SELECT cannot
    // see the newly committed row. Issue a fresh SELECT to see it.
    const retryRow = await db
      .select({ id: factSnapshots.id })
      .from(factSnapshots)
      .where(
        sql`${factSnapshots.sourceId} = ${primarySourceId} AND ${factSnapshots.payloadHash} = ${input.hash}`,
      )
      .limit(1);
    if (retryRow[0]?.id) return retryRow[0].id;
    throw new Error(
      `failed to resolve fact_snapshot id for ${primarySourceId}:${input.hash}`,
    );
  }

  await db
    .insert(factSnapshots)
    .values({
      sourceId: primarySourceId,
      upstreamRef: input.upstreamRef,
      payloadHash: input.hash,
      payload: input.upstreamPayload as object,
      upstreamVintageLabel: input.upstreamVintageLabel,
    })
    .onConflictDoNothing({
      target: [factSnapshots.sourceId, factSnapshots.payloadHash],
    });

  const snapshotIdRow = await db
    .select({ id: factSnapshots.id })
    .from(factSnapshots)
    .where(
      sql`${factSnapshots.sourceId} = ${primarySourceId} AND ${factSnapshots.payloadHash} = ${input.hash}`,
    )
    .limit(1);
  if (snapshotIdRow[0]?.id) return snapshotIdRow[0].id;
  throw new Error(
    `failed to resolve fact_snapshot id for ${primarySourceId}:${input.hash}`,
  );
}

export async function runFactbookSync<TExtra extends object>(
  params: RunFactbookSyncParams<TExtra>,
): Promise<NumericSyncResultBase & TExtra> {
  const { db, options, sourceId } = params;
  const primarySourceId =
    params.snapshotSourceId ??
    (Array.isArray(sourceId) ? sourceId[0]! : sourceId);
  const nowFn = options.now ?? (() => new Date());
  const runDate = nowFn();
  const currentUtcYear = runDate.getUTCFullYear();
  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();
  const log = options.onProgress ?? (() => {});
  const errors: string[] = [];
  const dryRun = options.dryRun ?? false;
  const atlasReleaseId = dryRun
    ? undefined
    : resolveAtlasReleaseId(options.atlasReleaseId);
  const writeFact = options.writeFact ?? upsertCountryFactWithHistory;
  const touchedPairs = new Set<string>();
  const existingFacts = dryRun
    ? new Map<string, ExistingFactRecord>()
    : await preloadExistingFactsForSource(db, primarySourceId);
  const snapshotIdCache = new Map<string, string>();
  let totalWritten = 0;
  let rowsMutated = 0;
  let recoveredDisputePairs = 0;
  let maxFreshnessAtMs = runDate.getTime();

  // Pre-seed pending dispute recovery from every preloaded row whose retrieved_at
  // is newer than sources.last_sync_at (or when last_sync_at is NULL). Doing this
  // up front ensures a partial/filtered follow-up run cannot advance last_sync_at
  // past an omitted row's unfinished dispute.
  for (const [pairKey, existing] of existingFacts) {
    if (!hasPendingDisputePersistence(existing)) continue;
    touchedPairs.add(pairKey);
    recoveredDisputePairs += 1;
    const retrievedMs = parseUtcTimestampMs(existing.retrievedAt);
    if (retrievedMs !== null && retrievedMs > maxFreshnessAtMs) {
      maxFreshnessAtMs = retrievedMs;
    }
  }

  const ctx: FactbookSyncContext & { earlyExit: (extra: TExtra) => never } = {
    db,
    sourceId: primarySourceId,
    dryRun,
    log,
    errors,
    atlasReleaseId,
    writeFact,
    runDate,
    currentUtcYear,
    get totalWritten() {
      return totalWritten;
    },
    resolveFactKey(factKey, sourceLabel) {
      const def = getFactKey(factKey);
      if (!def) {
        errors.push(`unknown fact-key '${factKey}' for ${sourceLabel} (registry mismatch)`);
        return null;
      }
      return def;
    },
    isWithinEnvelope: isWithinFactEnvelope,
    markTouched(jurisdictionId, factKey, written = true) {
      touchedPairs.add(`${jurisdictionId}|${factKey}`);
      if (written) {
        totalWritten += 1;
        rowsMutated += 1;
      }
    },
    recordSubfeed(source, target, rowsWritten) {
      return recordRequiredSubfeedOutcome({ errors, source, target, rowsWritten });
    },
    async writeObservation(input) {
      if (dryRun) {
        log(
          input.dryLogLine ??
            `  [DRY] ${input.jurisdictionSlug} ${input.factKey} = ${input.numericValue ?? input.factValue} (${input.factYear})`,
        );
        totalWritten += 1;
        touchedPairs.add(`${input.jurisdictionId}|${input.factKey}`);
        return true;
      }

      const pairKey = `${input.jurisdictionId}|${input.factKey}`;
      const existing = existingFacts.get(pairKey);
      const now = nowFn();
      const unchanged =
        existing !== undefined && observationMatchesExisting(existing, input);

      if (unchanged && !shouldRenewRetrievedAt(existing.retrievedAt, now)) {
        totalWritten += 1;
        return true;
      }

      try {
        let snapshotId: string;
        if (existing && existing.sourceHash === input.hash && existing.snapshotId != null) {
          snapshotId = existing.snapshotId;
        } else if (snapshotIdCache.has(input.hash)) {
          snapshotId = snapshotIdCache.get(input.hash)!;
        } else {
          snapshotId = await upsertFactSnapshotId(db, primarySourceId, input);
          snapshotIdCache.set(input.hash, snapshotId);
        }

        const values = {
          jurisdictionId: input.jurisdictionId,
          factKey: input.factKey,
          factGroup: input.factKeyDef.group,
          category: input.factKeyDef.category,
          sourceId: primarySourceId,
          sourceUrl: input.sourceUrl,
          references: input.referencesPayload,
          sourceHash: input.hash,
          factValue: input.factValue ?? String(input.numericValue ?? ""),
          factValueNumeric: input.numericValue,
          factUnit: input.factKeyDef.unit ?? null,
          factYear: input.factYear,
          valueJson: input.valueJson ?? null,
          asOf: input.asOf,
          retrievedAt: now,
          upstreamVintageLabel: input.upstreamVintageLabel,
          methodologyVersion: "v0.1-beta",
          status: "active",
          statusReason: null,
          snapshotId,
          sourceNote: input.sourceNote ?? null,
          ...(input.valueType !== undefined
            ? { valueType: input.valueType }
            : {}),
          ...(input.growthMethodology !== undefined
            ? { growthMethodology: input.growthMethodology }
            : {}),
        };
        await writeFact(db, {
          values,
          history: routineCountryFactHistory(values, atlasReleaseId!),
        });
        existingFacts.set(pairKey, {
          jurisdictionId: input.jurisdictionId,
          factKey: input.factKey,
          factGroup: input.factKeyDef.group,
          category: input.factKeyDef.category,
          sourceUrl: input.sourceUrl,
          references: input.referencesPayload,
          sourceHash: input.hash,
          factValue: values.factValue,
          factValueNumeric: values.factValueNumeric,
          factUnit: values.factUnit,
          factYear: values.factYear,
          valueJson: values.valueJson,
          valueStatus: "observed",
          valueStatusReason: null,
          asOf: values.asOf,
          dataVintageYear: null,
          retrievedAt: now,
          upstreamVintageLabel: values.upstreamVintageLabel,
          methodologyVersion: values.methodologyVersion,
          snapshotId,
          sourceNote: values.sourceNote,
          valueType: input.valueType ?? "measured",
          growthMethodology: input.growthMethodology ?? null,
          sourceLastSyncAt: existing?.sourceLastSyncAt ?? null,
        });
        if (now.getTime() > maxFreshnessAtMs) {
          maxFreshnessAtMs = now.getTime();
        }
        totalWritten += 1;
        rowsMutated += 1;
        if (!unchanged || (existing !== undefined && hasPendingDisputePersistence(existing))) {
          touchedPairs.add(pairKey);
        }
        return true;
      } catch (err) {
        errors.push(
          `${input.jurisdictionSlug} ${input.factKey}: ${
            err instanceof Error ? err.message : err
          }`,
        );
        return false;
      }
    },
    earlyExit(extra) {
      throw new SyncEarlyReturn(extra);
    },
  };

  let extra: TExtra;
  try {
    extra = await params.execute(ctx);
  } catch (err) {
    if (err instanceof SyncEarlyReturn) {
      const finishedAtMs = Date.now();
      return {
        startedAt,
        finishedAt: new Date(finishedAtMs).toISOString(),
        durationMs: finishedAtMs - startedAtMs,
        totalWritten: 0,
        disputes: null,
        errors,
        dryRun,
        ...(err.extra as TExtra),
      };
    }
    throw err;
  }

  let disputes: PersistDisputeSummary | null = null;
  if (touchedPairs.size > 0) {
    const touched = [...touchedPairs].map((s) => {
      const [jurisdictionId, factKey] = s.split("|");
      return { jurisdictionId, factKey };
    });
    log(
      `→ persisting resolver-proposed disputes across ${touched.length} (jurisdiction, fact-key) pairs…`,
    );
    try {
      disputes = await (options.persistDisputes ?? persistProposedDisputes)(
        db,
        touched,
        {
          dryRun: options.dryRun,
          deadlineAtMs: followUpCutoffAtMs(),
          onProgress: (line) => {
            if (line.startsWith("[DRY]")) return;
            log(`  ${line}`);
          },
        },
      );
      for (const e of disputes.errors) errors.push(`disputes: ${e}`);
    } catch (err) {
      errors.push(
        `dispute persistence failed: ${
          err instanceof Error ? err.message : err
        }`,
      );
    }
  }

  const finalNowMs = nowFn().getTime();
  const stampAt = new Date(Math.max(finalNowMs, maxFreshnessAtMs));
  await markExternalSourceSyncedAfterAggregateSuccess({
    sourceIds: sourceId,
    rowsWritten: rowsMutated + recoveredDisputePairs,
    dryRun: options.dryRun,
    at: stampAt,
    executor: db,
    errors,
    markSynced: options.markSynced ?? markSourcesSynced,
  });

  const finishedAtMs = Date.now();
  return {
    startedAt,
    finishedAt: new Date(finishedAtMs).toISOString(),
    durationMs: finishedAtMs - startedAtMs,
    totalWritten,
    disputes,
    errors,
    dryRun,
    ...extra,
  };
}
