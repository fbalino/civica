import { NSO_SOURCE_BY_ISO3 } from "./nso-overrides";
import { PUBLISHER_IDS } from "./reader-language";
import { getFactKey } from "./fact-keys";
import type { FactRow, FactRowStatus } from "./types";

/**
 * Invented records in many mixtures, for tests that hold for any record set:
 * numbers and words, each status, forecasts, missing dates, all publishers.
 */
export function* resolverFixtures(): Generator<{ factKey: string; rows: FactRow[]; iso3: string | null }> {
  // A fixed sequence, so a failure can be run again.
  let state = 7;
  const next = (below: number) => {
    state = (state * 48271) % 2147483647;
    return state % below;
  };
  const pick = <T,>(items: readonly T[]) => items[next(items.length)];
  const facts = ["population_total", "life_expectancy_years", "gdp_per_capita_usd", "gdp_real_growth_rate", "unemployment_rate_pct", "infant_mortality_per_1000", "capital", "electoral_system", "area_total_km2"];
  const statuses: readonly FactRowStatus[] = ["active", "active", "active", "active", "rejected", "superseded", "demoted"];
  for (let round = 0; round < 400; round += 1) {
    const factKey = pick(facts);
    const def = getFactKey(factKey)!;
    const middle = factKey === "population_total" ? 4_000_000 : factKey === "area_total_km2" ? 180_000 : factKey === "gdp_per_capita_usd" ? 30_000 : 12;
    const publishers = [...new Set(Array.from({ length: next(6) }, () => pick(PUBLISHER_IDS)))];
    const rows = publishers.map((sourceId, i): FactRow => {
      const year = 2019 + next(8);
      const dated = next(8) > 0;
      const value = def.unit ? middle * (0.9 + next(20) / 100) : null;
      const status = pick(statuses);
      return {
        id: `${round}-${i}`,
        jurisdictionId: "sample",
        factKey,
        factGroup: def.group,
        category: def.category,
        sourceId,
        sourceUrl: next(3) ? "https://example.org/page" : null,
        wikidataQid: null,
        wikidataPid: null,
        wikidataRank: sourceId === "wikidata" ? pick(["preferred", "normal"] as const) : null,
        references: next(2) ? [{ url: "https://www.worldbank.org/" }] : null,
        factValue: value === null ? pick(["Sampleton", "New Sampleton"]) : null,
        factValueNumeric: value,
        factUnit: null,
        factYear: dated ? year : null,
        valueJson: null,
        asOf: dated ? pick([`${year}-01-01`, `${year}-06-30`]) : null,
        dataVintageYear: sourceId === "cia_factbook" && dated && next(2) ? year - 1 : null,
        retrievedAt: "2026-05-02T00:00:00Z",
        upstreamVintageLabel: null,
        methodologyVersion: "v0.3-beta",
        status,
        statusReason: status === "active" ? null : pick(["country_mismatch", `plausibility_envelope:${factKey}:9e+9:[0,100]`, "demoted_by_dispute_9"]),
        sourceNote: null,
        valueType: next(4) === 0 ? "projected" : "measured",
        growthMethodology: factKey === "gdp_real_growth_rate" ? pick(["annual_yoy", "annual_yoy", "qoq_seasonally_adjusted"] as const) : null,
      };
    });
    yield { factKey, rows, iso3: pick([null, ...Object.keys(NSO_SOURCE_BY_ISO3)]) };
  }
}
