/**
 * Phase F.3.5 — Jurisdictions cache refresh.
 *
 * Walks every jurisdiction, runs the resolver for each cached
 * fact-key, and writes the canonical value back into the
 * corresponding `jurisdictions` column. This is the only place
 * allowed to write to those columns; surfaces that need fast
 * bounded-freshness reads consume from `readCachedField()` in `api.ts`.
 *
 * Methodology: ~/civica/plan/phase-f-methodology-v0.1.md §1.0
 * Schema doc:  ~/civica/plan/phase-f-schema-v0.1.md §11
 * Plan:        ~/civica/plan/phase-f-implementation-plan.md F.3.5
 *
 * The contract: the resolver IS the source of truth. These cache
 * columns are eventually-consistent. The cron runs nightly after
 * sync jobs complete (06:30 UTC).
 */

import { and, eq, inArray } from "drizzle-orm";

import { countryFacts, jurisdictions } from "@/lib/db/schema";
import {
  cachedJurisdictionColumns,
  getCanonicalFactsForJurisdiction,
  JURISDICTION_FACT_CACHE_MAX_AGE_MS,
  type CachedField,
} from "./api";
import { getFactKey } from "./fact-keys";
import { dbRowToFactRow } from "./fact-row";
import { resolveFromRows } from "./resolver";
import type { FactRow, ResolverOutput } from "./types";

type Db = typeof import("@/lib/db").db;

/**
 * Mapping from `jurisdictions` cached column → canonical fact-key.
 *
 * If a fact-key flip in F.3 hasn't happened yet (i.e. the resolver
 * still prefers CIA), the cache value will be the CIA value — same
 * as today. Once the flip happens, the cache picks up the new
 * canonical value automatically on the next nightly run.
 */
const COLUMN_TO_FACT_KEY: Record<CachedField, string> = {
  capital: "capital",
  population: "population_total",
  // jurisdictions.gdp_billions has historically held PPP GDP per
  // the 2026-05-01 atlas-masthead-facts decision (project memory):
  // "GDP in the masthead is CIA Factbook real GDP PPP and must be
  // labeled GDP (PPP). If a future task switches to nominal GDP,
  // update the label and source at the same time." We keep PPP
  // here so existing display labels stay correct. F.4's atlas
  // masthead migration will change to resolver-direct calls and
  // can pick nominal vs PPP explicitly per surface.
  gdpBillions: "gdp_ppp_usd_billions",
  areaSqKm: "area_total_km2",
  languages: "official_languages",
  currency: "currency_code",
  democracyIndex: "vdem_row",
};

const ALL_CACHE_FIELDS = Object.keys(COLUMN_TO_FACT_KEY) as CachedField[];

type CacheUpdate = Partial<{
  capital: string | null;
  population: number | null;
  gdpBillions: number | null;
  areaSqKm: number | null;
  languages: string | null;
  currency: string | null;
  democracyIndex: number | null;
  factCacheRefreshedAt: Date;
}>;

export interface CacheRefreshSummary {
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  jurisdictionsRefreshed: number;
  /** Non-null canonical values committed (or projected by a dry run). */
  fieldsWritten: number;
  /** Withdrawn/unavailable canonical values cleared (or projected by a dry run). */
  fieldsCleared: number;
  errors: string[];
  dryRun: boolean;
}

export interface CacheJurisdiction {
  id: string;
  slug: string;
  iso3?: string | null;
  capital?: string | null;
  population?: number | null;
  gdpBillions?: number | null;
  areaSqKm?: number | null;
  languages?: string | null;
  currency?: string | null;
  democracyIndex?: number | null;
  factCacheRefreshedAt?: Date | null;
}

function cachedFieldEqual(
  field: CachedField,
  stored: string | number | null | undefined,
  next: string | number | null | undefined,
): boolean {
  const a = stored ?? null;
  const b = next ?? null;
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  if (field === "gdpBillions" || field === "democracyIndex") {
    return Math.fround(Number(a)) === Math.fround(Number(b));
  }
  return a === b;
}

function hasStoredCacheSnapshot(
  j: CacheJurisdiction,
  cacheFields: readonly CachedField[],
): boolean {
  return cacheFields.every((field) => Object.prototype.hasOwnProperty.call(j, field));
}

function cacheTimestampNeedsRenewal(
  stored: Date | null | undefined,
  now: Date,
): boolean {
  if (!(stored instanceof Date) || !Number.isFinite(stored.getTime())) {
    return true;
  }
  const ageMs = now.getTime() - stored.getTime();
  // Renew once half the 24h freshness window has elapsed (or if stored is in the future),
  // so nightly runs keep every jurisdiction fresh in one bulk UPDATE while immediate reruns do 0 writes.
  return ageMs < 0 || ageMs >= JURISDICTION_FACT_CACHE_MAX_AGE_MS / 2;
}

async function loadBulkFactsByJurisdiction(
  db: Db,
  factKeys: readonly string[],
  jurisdictionIds: readonly string[],
  singleJurisdictionId?: string,
): Promise<Map<string, Map<string, FactRow[]>>> {
  const byJurisdiction = new Map<string, Map<string, FactRow[]>>();
  if (factKeys.length === 0 || jurisdictionIds.length === 0) {
    return byJurisdiction;
  }

  const whereClause = singleJurisdictionId
    ? and(
        eq(countryFacts.jurisdictionId, singleJurisdictionId),
        inArray(countryFacts.factKey, [...factKeys]),
      )
    : inArray(countryFacts.factKey, [...factKeys]);

  const dbRows = await db.select().from(countryFacts).where(whereClause);
  for (const rawRow of dbRows) {
    const row = dbRowToFactRow(rawRow);
    let byKey = byJurisdiction.get(row.jurisdictionId);
    if (!byKey) {
      byKey = new Map<string, FactRow[]>();
      byJurisdiction.set(row.jurisdictionId, byKey);
    }
    let bucket = byKey.get(row.factKey);
    if (!bucket) {
      bucket = [];
      byKey.set(row.factKey, bucket);
    }
    bucket.push(row);
  }
  return byJurisdiction;
}

function resolveJurisdictionFactsInMemory(
  jurisdictionId: string,
  jurisdictionIso3: string | null | undefined,
  factKeys: readonly string[],
  byKey: ReadonlyMap<string, FactRow[]> | undefined,
): Record<string, ResolverOutput> {
  const out: Record<string, ResolverOutput> = {};
  for (const factKey of factKeys) {
    const rows = byKey?.get(factKey) ?? [];
    const factKeyDef = getFactKey(factKey);
    if (!factKeyDef) {
      const active = rows.filter((r) => r.status === "active");
      const canonical = active[0] ?? null;
      out[factKey] = {
        jurisdictionId,
        jurisdictionIso3: jurisdictionIso3 ?? null,
        factKey,
        canonical,
        alternates: active,
        all: rows,
        isDisputed: false,
        decisionReason: active.length > 0 ? "single_source" : "no_active_rows",
        agreementStatus: active.length <= 1 ? "single_source" : undefined,
        decisionTrace: [],
        proposedDisputes: [],
        canonicalIsProjection: canonical?.valueType === "projected",
      };
      continue;
    }
    const resolution = resolveFromRows(rows, factKeyDef, jurisdictionIso3 ?? null);
    out[factKey] = {
      jurisdictionId,
      jurisdictionIso3: jurisdictionIso3 ?? null,
      factKey,
      ...resolution,
      isDisputed: false,
    };
  }
  return out;
}

/**
 * Refresh the jurisdictions cache for all jurisdictions, or for a
 * single jurisdiction if `jurisdictionId` is provided.
 *
 * Reads all jurisdictions and cached `country_facts` in bulk (2 queries),
 * resolves each jurisdiction in memory, writes only rows whose cached
 * columns changed, and refreshes `fact_cache_refreshed_at` for unchanged
 * full-refresh rows in one bulk UPDATE when needed to stay inside the 24h
 * freshness window.
 *
 * Idempotent on re-run. Errors per-jurisdiction are caught and
 * counted; one bad jurisdiction doesn't fail the whole pass.
 */
export async function refreshJurisdictionCache(
  db: Db,
  options: {
    jurisdictionId?: string;
    onProgress?: (line: string) => void;
    dryRun?: boolean;
    jurisdictions?: CacheJurisdiction[];
    resolveFacts?: typeof getCanonicalFactsForJurisdiction;
    /** Restrict a repair to specific cache columns. Partial refreshes do not
     * advance the row-wide freshness timestamp because untouched fields were
     * not revalidated. The scheduled full refresh keeps the default. */
    fields?: CachedField[];
    /** Clock override for deterministic freshness tests. */
    now?: () => Date;
  } = {}
): Promise<CacheRefreshSummary> {
  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();
  const refreshNow = (options.now ?? (() => new Date()))();
  const log = options.onProgress ?? (() => {});
  const cacheFields = options.fields ?? ALL_CACHE_FIELDS;
  if (cacheFields.length === 0 || new Set(cacheFields).size !== cacheFields.length) {
    throw new Error("Cache refresh fields must be non-empty and unique");
  }
  const factKeys = cacheFields.map((field) => COLUMN_TO_FACT_KEY[field]);
  const isFullRefresh = cacheFields.length === ALL_CACHE_FIELDS.length;

  const jurisdictionRows: CacheJurisdiction[] =
    options.jurisdictions ??
    (options.jurisdictionId
      ? await db
          .select({
            id: jurisdictions.id,
            slug: jurisdictions.slug,
            iso3: jurisdictions.iso3,
            ...cachedJurisdictionColumns,
          })
          .from(jurisdictions)
          .where(eq(jurisdictions.id, options.jurisdictionId))
      : await db
          .select({
            id: jurisdictions.id,
            slug: jurisdictions.slug,
            iso3: jurisdictions.iso3,
            ...cachedJurisdictionColumns,
          })
          .from(jurisdictions));

  log(
    `${jurisdictionRows.length} jurisdiction(s) to refresh; ${factKeys.length} cached fact-key(s).`
  );

  // Bulk-load all relevant country_facts in one query when using the default
  // resolver path (2 read queries total instead of 1 + 3*N sequential queries).
  const bulkFactsByJurisdiction = options.resolveFacts
    ? null
    : await loadBulkFactsByJurisdiction(
        db,
        factKeys,
        jurisdictionRows.map((j) => j.id),
        options.jurisdictionId,
      );

  let jurisdictionsRefreshed = 0;
  let fieldsWritten = 0;
  let fieldsCleared = 0;
  const errors: string[] = [];
  const unchangedNeedingTimestamp: Array<{
    id: string;
    slug: string;
    written: number;
    cleared: number;
  }> = [];

  for (const j of jurisdictionRows) {
    try {
      const resolved = options.resolveFacts
        ? await options.resolveFacts(j.id, factKeys)
        : resolveJurisdictionFactsInMemory(
            j.id,
            j.iso3,
            factKeys,
            bulkFactsByJurisdiction?.get(j.id),
          );

      // Every cache column participates in the same atomic update. A missing
      // canonical clears its former value; retaining it while advancing the
      // refresh timestamp would falsely relabel stale data as current.
      const update: CacheUpdate = {};
      for (const field of cacheFields) update[field] = null;
      if (isFullRefresh) update.factCacheRefreshedAt = refreshNow;

      const popResult = resolved["population_total"];
      if (cacheFields.includes("population") && popResult?.canonical) {
        const v = popResult.canonical.factValueNumeric;
        update.population = v === null ? null : Math.round(v);
      }

      const gdpResult = resolved["gdp_ppp_usd_billions"];
      if (cacheFields.includes("gdpBillions") && gdpResult?.canonical) {
        update.gdpBillions = gdpResult.canonical.factValueNumeric;
      }

      const areaResult = resolved["area_total_km2"];
      if (cacheFields.includes("areaSqKm") && areaResult?.canonical) {
        const v = areaResult.canonical.factValueNumeric;
        update.areaSqKm = v === null ? null : Math.round(v);
      }

      const capitalResult = resolved["capital"];
      if (cacheFields.includes("capital") && capitalResult?.canonical?.factValue) {
        update.capital = capitalResult.canonical.factValue;
      }

      const langsResult = resolved["official_languages"];
      if (cacheFields.includes("languages") && langsResult?.canonical?.factValue) {
        update.languages = langsResult.canonical.factValue;
      }

      const currencyResult = resolved["currency_code"];
      if (cacheFields.includes("currency") && currencyResult?.canonical?.factValue) {
        update.currency = currencyResult.canonical.factValue;
      }

      // democracy_index column historically held a numeric scalar
      // representing democracy. With Phase F's vdem_row cache target,
      // we map the V-Dem RoW bucket to a 1–4 numeric for back-compat
      // with surfaces that read jurisdictions.democracy_index as a
      // sortable number. F.4's site-wide migration replaces those
      // reads with resolver calls, at which point this mapping can
      // be retired.
      const vdemResult = resolved["vdem_row"];
      if (cacheFields.includes("democracyIndex") && vdemResult?.canonical?.factValue) {
        update.democracyIndex = mapVdemRowToOrdinal(
          vdemResult.canonical.factValue
        );
      }

      const cacheValues = cacheFields.map((field) => update[field]);
      const jurisdictionFieldsWritten = cacheValues.filter(
        (value) => value !== null
      ).length;
      const jurisdictionFieldsCleared =
        cacheValues.length - jurisdictionFieldsWritten;

      const hasSnapshot = hasStoredCacheSnapshot(j, cacheFields);
      const dataChanged =
        !hasSnapshot ||
        cacheFields.some((field) => !cachedFieldEqual(field, j[field], update[field]));

      if (!dataChanged) {
        if (
          !options.dryRun &&
          isFullRefresh &&
          cacheTimestampNeedsRenewal(j.factCacheRefreshedAt, refreshNow)
        ) {
          unchangedNeedingTimestamp.push({
            id: j.id,
            slug: j.slug,
            written: jurisdictionFieldsWritten,
            cleared: jurisdictionFieldsCleared,
          });
        } else {
          fieldsWritten += jurisdictionFieldsWritten;
          fieldsCleared += jurisdictionFieldsCleared;
          jurisdictionsRefreshed++;
        }
        continue;
      }

      if (!options.dryRun) {
        const updated = await db
          .update(jurisdictions)
          .set(update)
          .where(eq(jurisdictions.id, j.id))
          .returning({ id: jurisdictions.id });
        if (updated.length !== 1) {
          throw new Error(
            `cache refresh expected one committed jurisdiction row; updated ${updated.length}`
          );
        }
      }

      // Counts advance only after the atomic update is confirmed. Dry runs
      // intentionally report the same projected counts without writing.
      fieldsWritten += jurisdictionFieldsWritten;
      fieldsCleared += jurisdictionFieldsCleared;
      jurisdictionsRefreshed++;
    } catch (err) {
      const msg = `${j.slug}: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      log(`! ${msg}`);
    }
  }

  // Renew `fact_cache_refreshed_at` in one bulk UPDATE for unchanged full-refresh
  // rows so the 24-hour `JURISDICTION_FACT_CACHE_MAX_AGE_MS` contract holds
  // without rewriting unchanged data columns row by row.
  if (!options.dryRun && unchangedNeedingTimestamp.length > 0) {
    try {
      const ids = unchangedNeedingTimestamp.map((entry) => entry.id);
      const updated = await db
        .update(jurisdictions)
        .set({ factCacheRefreshedAt: refreshNow })
        .where(inArray(jurisdictions.id, ids))
        .returning({ id: jurisdictions.id });
      const committedIds = new Set(updated.map((row) => row.id));
      for (const entry of unchangedNeedingTimestamp) {
        if (committedIds.has(entry.id)) {
          fieldsWritten += entry.written;
          fieldsCleared += entry.cleared;
          jurisdictionsRefreshed++;
        } else {
          const msg = `${entry.slug}: cache refresh expected one committed jurisdiction row; updated 0`;
          errors.push(msg);
          log(`! ${msg}`);
        }
      }
    } catch (err) {
      const msg = `bulk cache timestamp refresh: ${
        err instanceof Error ? err.message : String(err)
      }`;
      errors.push(msg);
      log(`! ${msg}`);
    }
  }

  const finishedAtMs = Date.now();
  return {
    startedAt,
    finishedAt: new Date(finishedAtMs).toISOString(),
    durationMs: finishedAtMs - startedAtMs,
    jurisdictionsRefreshed,
    fieldsWritten,
    fieldsCleared,
    errors,
    dryRun: options.dryRun ?? false,
  };
}

/**
 * Map V-Dem Regimes of the World bucket label to a 1–4 ordinal.
 * Used to keep `jurisdictions.democracy_index` (numeric column)
 * populated for legacy callers. Higher = more democratic.
 *
 * Closed Autocracy = 1, Electoral Autocracy = 2,
 * Electoral Democracy = 3, Liberal Democracy = 4.
 */
export function mapVdemRowToOrdinal(label: string): number | null {
  const norm = label.toLowerCase();
  if (norm.includes("liberal democracy")) return 4;
  if (norm.includes("electoral democracy")) return 3;
  if (norm.includes("electoral autocracy")) return 2;
  if (norm.includes("closed autocracy")) return 1;
  return null;
}
