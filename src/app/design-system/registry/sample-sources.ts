import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { getFactKey } from "@/lib/factbook/reconcile/fact-keys";
import { buildFactSourcePanel, factSourceRefOf, type FactSourceRef } from "@/lib/factbook/reconcile/fact-panel-model";
import { resolveFromRows } from "@/lib/factbook/reconcile/resolver";
import type { FactRow } from "@/lib/factbook/reconcile/types";

/**
 * Records of a country that does not exist, put through the real resolver, so
 * the examples say exactly what the site would say about such records.
 */
type SampleRecord = Pick<FactRow, "sourceId"> & Partial<FactRow> & { year?: number };

function sample(factKey: string, records: readonly SampleRecord[], isDisputed = false): { panel: FactSourcePanel; source: FactSourceRef } {
  const def = getFactKey(factKey);
  if (!def) throw new Error(`No fact ${factKey}`);
  const rows = records.map(
    ({ year, ...record }, i): FactRow => ({
      id: `sample-${factKey}-${i}`,
      jurisdictionId: "sample",
      factKey,
      factGroup: def.group,
      category: def.category,
      sourceUrl: null,
      wikidataQid: null,
      wikidataPid: null,
      wikidataRank: null,
      references: [{ url: "https://www.worldbank.org/" }],
      factValue: null,
      factValueNumeric: null,
      factUnit: null,
      factYear: year ?? null,
      valueJson: null,
      asOf: year ? `${year}-01-01` : null,
      dataVintageYear: null,
      retrievedAt: "2026-10-02T00:00:00Z",
      upstreamVintageLabel: null,
      methodologyVersion: "v0.3-beta",
      status: "active",
      statusReason: null,
      sourceNote: null,
      valueType: "measured",
      growthMethodology: null,
      ...record,
    }),
  );
  const output = { jurisdictionId: "sample", jurisdictionIso3: null, factKey, isDisputed, ...resolveFromRows(rows, def, null) };
  return { panel: buildFactSourcePanel(factKey, output), source: factSourceRefOf(output) };
}

export const SAMPLES = {
  differ: sample("population_total", [
    { sourceId: "world_bank", factValueNumeric: 4_184_688, year: 2025 },
    { sourceId: "un_data", factValueNumeric: 4_190_210, year: 2024, upstreamVintageLabel: "UN WPP 2024 Revision" },
    { sourceId: "imf_weo", factValueNumeric: 4_310_000, year: 2031, valueType: "projected", upstreamVintageLabel: "IMF WEO 2026 April" },
    { sourceId: "cia_factbook", factValueNumeric: 4_279_444, year: 2025, dataVintageYear: 2024, upstreamVintageLabel: "CIA Factbook 2026-01-frozen" },
    { sourceId: "wikidata", factValueNumeric: 4_256_750, year: 2017 },
  ]),
  family: sample("life_expectancy_years", [
    { sourceId: "un_data", factValueNumeric: 78.29, year: 2024, upstreamVintageLabel: "UN WPP 2024 Revision" },
    { sourceId: "world_bank", factValueNumeric: 78.29, year: 2024 },
    { sourceId: "cia_factbook", factValueNumeric: 78.9, year: 2024 },
    { sourceId: "undp_hdi", factValueNumeric: 78.1, year: 2023 },
    { sourceId: "who_gho", factValueNumeric: 77.1, year: 2023 },
    { sourceId: "wikidata", factValueNumeric: 78, year: 2022 },
  ]),
  forecast: sample("gdp_ppp_usd_billions", [
    { sourceId: "cia_factbook", factValueNumeric: 108.5, year: 2024 },
    { sourceId: "imf_weo", factValueNumeric: 167, year: 2031, valueType: "projected", upstreamVintageLabel: "IMF WEO 2026 April" },
  ]),
  same: sample("birth_rate", [
    { sourceId: "un_data", factValueNumeric: 9.83, year: 2024 },
    { sourceId: "world_bank", factValueNumeric: 9.83, year: 2024 },
  ]),
  years: sample("unemployment_rate_pct", [
    { sourceId: "ilo_ilostat", factValueNumeric: 7.5, year: 2025 },
    { sourceId: "cia_factbook", factValueNumeric: 8.5, year: 2024 },
  ]),
  words: sample("capital", [{ sourceId: "cia_factbook", factValue: "Sampleton" }]),
  review: sample("inflation_rate", [{ sourceId: "world_bank", factValueNumeric: 4.7, year: 2025 }], true),
  /** One record a reviewer set aside. */
  aside: sample("population_total", [
    { sourceId: "world_bank", factValueNumeric: 36_282, year: 2025 },
    { sourceId: "un_data", factValueNumeric: 37_548, year: 2024 },
    { sourceId: "cia_factbook", factValueNumeric: 82_011, year: 2024, status: "demoted", statusReason: "demoted_by_dispute_sample" },
  ]),
  /** Growth of a year beside growth over four quarters. */
  measures: sample("gdp_real_growth_rate", [
    { sourceId: "world_bank", factValueNumeric: 2.3, year: 2025, growthMethodology: "annual_yoy" },
    { sourceId: "ibge_br", factValueNumeric: 1.9, year: 2026, growthMethodology: "four_quarter_accumulated_yoy" },
    { sourceId: "imf_weo", factValueNumeric: 2.5, year: 2031, valueType: "projected", growthMethodology: "annual_yoy" },
  ]),
  unused: sample("military_expenditure_pct_gdp", [
    { sourceId: "cia_factbook", factValueNumeric: 2.01e12, status: "rejected", statusReason: "plausibility_envelope:military_expenditure_pct_gdp:2.01e+12:[0,100]" },
  ]),
};
