import { sql } from "drizzle-orm";
import { readerNameOf } from "./reader-name";
import { db } from "./index";
import { resultRows, toIso } from "./rows";

/**
 * Wide, one-row-per-country matrix backing the multi-column `/rankings`
 * table. Every sensible country-level metric Civica tracks with broad
 * coverage becomes a column, each carrying its own numeric value + source
 * provenance (source id + retrieved date) so the page can render a
 * per-column `<SourceDot>`. Consumers sort client-side.
 *
 * Two provenance layers are unioned per country:
 *  - Structural / factbook facts from `country_facts`, deduped to one
 *    canonical row per (jurisdiction, fact_key) with the same DISTINCT ON
 *    rule as `rankCountriesByFact` (prefer status='active', then newest
 *    vintage) so a second source row can never inflate or repeat a value.
 *  - Governance scores from the beta Civica Index: the composite
 *    (`ci_composite_scores`) plus the four normalized 0-100 dimension
 *    scores (`ci_dimension_scores`), both pinned to `methodology_version =
 *    'beta'` at the latest available quarter (see the CI read-query
 *    invariant — a v1.0/beta mix double-counts).
 *
 * A metric a country lacks is simply absent from `metrics`; the UI renders
 * an em-dash. Only sovereign states are included.
 */
export type RankingMetricCell = {
  /** Numeric value used for sorting + formatting. */
  value: number;
  /** Source id for the `<SourceDot>` (e.g. "cia_factbook", "undp_hdi"). */
  source: string;
  /** ISO string for the dot's freshness label, or null. */
  retrievedAt: string | null;
};

export type RankingCountryRow = {
  slug: string;
  name: string;
  iso2: string | null;
  /** Keyed by ranking-metric id (see RANKING_COLUMNS on the page). */
  metrics: Record<string, RankingMetricCell>;
};

/** country_facts fact keys surfaced as ranking columns, keyed by the
 *  column id the page uses. Kept here so the pivot and the page agree. */
const RANKING_FACT_KEYS: Record<string, string> = {
  population: "population",
  gdp_ppp: "gdp_ppp",
  gdp_per_capita_ppp: "gdp_per_capita_ppp",
  total_area: "total_area",
  life_expectancy: "life_expectancy",
  hdi_score: "hdi_score",
  literacy_rate: "literacy_rate",
  median_age: "median_age",
};

export async function getRankingsMatrix(): Promise<RankingCountryRow[]> {
  const factKeys = Object.values(RANKING_FACT_KEYS);

  const byId = new Map<string, RankingCountryRow & { id: string }>();
  const ensure = (
    id: string,
    slug: string,
    name: string,
    iso2: string | null,
  ) => {
    let row = byId.get(id);
    if (!row) {
      row = { id, slug, name, iso2, metrics: {} };
      byId.set(id, row);
    }
    return row;
  };

  // Reverse maps: fact_key/dimension -> column id.
  const factKeyToColumn = new Map(
    Object.entries(RANKING_FACT_KEYS).map(([col, key]) => [key, col]),
  );

  // ── country_facts (canonical row per (jurisdiction, fact_key)) ──
  const factResult = await db.execute(sql`
    SELECT
      j.id            AS jurisdiction_id,
      j.slug,
      ${readerNameOf("j")} AS name,
      j.iso2,
      cf.fact_key,
      cf.fact_value_numeric,
      cf.source_id,
      cf.retrieved_at
    FROM (
      SELECT DISTINCT ON (jurisdiction_id, fact_key)
        jurisdiction_id, fact_key, fact_value_numeric, source_id, retrieved_at
      FROM country_facts
      WHERE fact_key IN ${factKeys} AND fact_value_numeric IS NOT NULL
      ORDER BY
        jurisdiction_id,
        fact_key,
        (status = 'active' OR status IS NULL) DESC,
        as_of DESC NULLS LAST,
        retrieved_at DESC
    ) cf
    JOIN jurisdictions j
      ON j.id = cf.jurisdiction_id
      AND j.type = 'sovereign_state' AND LOWER(j.name) <> 'none'
  `);
  const factRows = (
    resultRows(factResult)
  ) as Array<{
    jurisdiction_id: string;
    slug: string;
    name: string;
    iso2: string | null;
    fact_key: string;
    fact_value_numeric: number | string | null;
    source_id: string;
    retrieved_at: string | Date | null;
  }>;

  for (const r of factRows) {
    const column = factKeyToColumn.get(r.fact_key);
    if (!column) continue;
    const value = Number(r.fact_value_numeric);
    if (!Number.isFinite(value)) continue;
    const row = ensure(r.jurisdiction_id, r.slug, r.name, r.iso2);
    row.metrics[column] = {
      value,
      source: r.source_id,
      retrievedAt: toIso(r.retrieved_at),
    };
  }

  return [...byId.values()].map(({ id: _id, ...row }) => row);
}
