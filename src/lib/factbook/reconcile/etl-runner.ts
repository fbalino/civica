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
import { eq, sql } from "drizzle-orm";

import { db as defaultDb } from "@/lib/db";
import { markSourcesSynced } from "@/lib/db/source-freshness";
import { factSnapshots, jurisdictions } from "@/lib/db/schema";
import {
  resolveAtlasReleaseId,
  routineCountryFactHistory,
  upsertCountryFactWithHistory,
  type CountryFactHistoryWriter,
} from "@/lib/factbook/country-fact-history-writer";
import { buildJurisdictionIso3Lookup } from "@/lib/jurisdictions/aliases";
import { followUpCutoffAtMs } from "@/lib/net/publisher-fetch";
import {
  persistProposedDisputes,
  type PersistDisputeSummary,
} from "./dispute-persistence";
import { getFactKey, type FactKeyDefinition } from "./fact-keys";
import {
  markExternalSourceSyncedAfterAggregateSuccess,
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
  const env = def.envelope;
  if (!env) return true;
  const min = env.isPercent
    ? env.min !== undefined
      ? env.min
      : -1
    : env.min;
  const max = env.isPercent
    ? env.max !== undefined
      ? env.max
      : 101
    : env.max;
  if (min !== undefined && numericValue < min) return false;
  if (max !== undefined && numericValue > max) return false;
  return true;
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

export async function runFactbookSync<TExtra extends object>(
  params: RunFactbookSyncParams<TExtra>,
): Promise<NumericSyncResultBase & TExtra> {
  const { db, options, sourceId } = params;
  const primarySourceId =
    params.snapshotSourceId ??
    (Array.isArray(sourceId) ? sourceId[0]! : sourceId);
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
  let totalWritten = 0;

  const ctx: FactbookSyncContext & { earlyExit: (extra: TExtra) => never } = {
    db,
    sourceId: primarySourceId,
    dryRun,
    log,
    errors,
    atlasReleaseId,
    writeFact,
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
      if (written) totalWritten += 1;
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

      try {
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
        const snapshotId = snapshotIdRow[0]?.id ?? null;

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
          retrievedAt: new Date(),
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
        totalWritten += 1;
        touchedPairs.add(`${input.jurisdictionId}|${input.factKey}`);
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

  await markExternalSourceSyncedAfterAggregateSuccess({
    sourceIds: sourceId,
    rowsWritten: totalWritten,
    dryRun: options.dryRun,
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
