import { resolveGrowthMethodology } from "@/lib/data/growth-methodology";
import { parseDataValueStatus } from "@/lib/data/value-state";
import type { FactRow, FactRowStatus } from "./types";

/**
 * Shared DB-row shape accepted by `dbRowToFactRow`. Compatible with both
 * Drizzle `countryFacts.$inferSelect` rows and selective reconciliation queries.
 */
export interface CountryFactDbRow {
  id: string;
  jurisdictionId: string;
  factKey: string;
  factGroup: string;
  category: string;
  sourceId: string;
  sourceUrl: string | null;
  wikidataQid: string | null;
  wikidataPid: string | null;
  wikidataRank: string | null;
  references: unknown;
  factValue: string | null;
  factValueNumeric: number | null;
  factUnit: string | null;
  factYear: number | null;
  valueJson: unknown;
  valueStatus?: string | null;
  valueStatusReason?: string | null;
  asOf: string | null;
  /** Real measurement year when different from prose stamp; drives freshness. */
  dataVintageYear?: number | null;
  retrievedAt: Date | string;
  upstreamVintageLabel: string | null;
  methodologyVersion: string;
  status: string;
  statusReason: string | null;
  sourceNote: string | null;
  /** `'measured'` (default) or `'projected'`. */
  valueType?: string | null;
  /** Growth-methodology discriminator; NULL on non-growth fact-keys. */
  growthMethodology?: string | null;
}

/**
 * Hydrate a `country_facts` database row into a resolver `FactRow`, preserving
 * `valueStatus`, `valueStatusReason`, `valueType`, numeric normalization, and
 * growth methodology consistently across live reads, resolver calls, and
 * vintage snapshots.
 */
export function dbRowToFactRow(row: CountryFactDbRow): FactRow {
  return {
    id: row.id,
    jurisdictionId: row.jurisdictionId,
    factKey: row.factKey,
    factGroup: (row.factGroup as FactRow["factGroup"]) ?? "B",
    category: row.category,
    sourceId: row.sourceId,
    sourceUrl: row.sourceUrl ?? null,
    wikidataQid: row.wikidataQid ?? null,
    wikidataPid: row.wikidataPid ?? null,
    wikidataRank:
      row.wikidataRank === "preferred" ||
      row.wikidataRank === "normal" ||
      row.wikidataRank === "deprecated"
        ? row.wikidataRank
        : null,
    references: Array.isArray(row.references)
      ? (row.references as unknown[])
      : null,
    factValue: row.factValue ?? null,
    factValueNumeric:
      row.factValueNumeric == null ? null : Number(row.factValueNumeric),
    factUnit: row.factUnit ?? null,
    factYear: row.factYear ?? null,
    valueJson: row.valueJson ?? null,
    valueStatus: parseDataValueStatus(row.valueStatus),
    valueStatusReason: row.valueStatusReason?.trim() || null,
    asOf: row.asOf ?? null,
    dataVintageYear: row.dataVintageYear ?? null,
    retrievedAt:
      row.retrievedAt instanceof Date
        ? row.retrievedAt.toISOString()
        : String(row.retrievedAt),
    upstreamVintageLabel: row.upstreamVintageLabel ?? null,
    methodologyVersion: row.methodologyVersion,
    status:
      row.status === "active" ||
      row.status === "rejected" ||
      row.status === "superseded" ||
      row.status === "demoted"
        ? (row.status as FactRowStatus)
        : "active",
    statusReason: row.statusReason ?? null,
    sourceNote: row.sourceNote ?? null,
    valueType: row.valueType === "projected" ? "projected" : "measured",
    growthMethodology: resolveGrowthMethodology(
      row.growthMethodology,
      row.sourceId,
      row.factKey,
    ),
  };
}
