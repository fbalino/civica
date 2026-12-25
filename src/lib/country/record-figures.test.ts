import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { RECORD_FACT_KEYS, recordSection } from "@/app/(reader)/country/[slug]/_sections/record";
import type { Cite } from "@/app/(reader)/country/[slug]/_sections/notes";
import { ALMANAC_FACT_KEYS } from "@/lib/almanac/reconcile";
import { OVERVIEW_FACT_KEYS } from "@/lib/compare/load-comparison";
import { factTitle } from "@/lib/factbook/reconcile/fact-format";
import { getFactKey } from "@/lib/factbook/reconcile/fact-keys";
import { buildFactSourcePanel } from "@/lib/factbook/reconcile/fact-panel-model";
import { resolveFromRows } from "@/lib/factbook/reconcile/resolver";
import type { FactRow, ResolverOutput } from "@/lib/factbook/reconcile/types";

/**
 * Older names the Factbook import still writes beside the ones every publisher
 * writes to. A page that asks for one sees a single record and calls it the
 * only one Civica holds.
 */
const SHADOWS = ["population", "life_expectancy", "gdp_ppp", "gdp_per_capita_ppp", "gdp_growth_rate", "inflation_rate_pct", "unemployment_rate", "total_area", "land_area", "water_area"];

test("a page with source cards asks for the facts all publishers write to, never for the Factbook's shadow of one", () => {
  const asked = { record: RECORD_FACT_KEYS, almanac: ALMANAC_FACT_KEYS, compare: OVERVIEW_FACT_KEYS };
  assert.deepEqual(Object.entries(asked).flatMap(([page, keys]) => keys.filter((key) => SHADOWS.includes(key)).map((key) => `${page}: ${key}`)), []);
});

/** One fact through the real resolver. */
function resolved(factKey: string, partial: Partial<FactRow>): ResolverOutput {
  const def = getFactKey(factKey)!;
  const row = {
    id: "row", jurisdictionId: "sample", factKey, factGroup: def.group, category: def.category, sourceUrl: null,
    references: [{ url: "https://www.worldbank.org/" }], factValue: null, factValueNumeric: null, factYear: 2025, asOf: "2025-01-01",
    dataVintageYear: null, retrievedAt: "2026-10-02T00:00:00Z", upstreamVintageLabel: null, status: "active", valueType: "measured", growthMethodology: null, methodologyVersion: "v0.3-beta",
    ...partial,
  } as unknown as FactRow;
  return { jurisdictionId: "sample", jurisdictionIso3: null, factKey, isDisputed: false, ...resolveFromRows([row], def, null) };
}

/** The words of the record that opens a country's page. */
const recordOf = (facts: Record<string, ResolverOutput>, { iso3 = null, isState = false }: { iso3?: string | null; isState?: boolean } = {}) =>
  renderToStaticMarkup(
    recordSection(
      {
        name: "Sampleland", iso2: null, iso3, official: null, status: { includeInSovereignStateCounts: isState, sources: [], label: "Sovereign state", note: "" } as never, government: null,
        sentence: { text: "Home to people.", ofFactbook: false }, people: null, facts,
        panels: new Map(Object.entries(facts).map(([key, output]) => [key, buildFactSourcePanel(key, output)])), compared: new Set(), method: "v0.3 beta",
        pictures: { bounds: null, mapImages: [], photos: [], has3D: false },
      },
      (() => []) as unknown as Cite,
    ),
  ).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("the record calls GDP per person what its series is, and says in whose dollars", () => {
  const text = recordOf({ gdp_per_capita_usd: resolved("gdp_per_capita_usd", { sourceId: "world_bank", factValueNumeric: 41_250 }) });
  assert.equal(factTitle("gdp_per_capita_usd"), "GDP per person (PPP)");
  assert.match(text, /GDP per person \(PPP\) .*\$41,250 .*World Bank, 2025, in current international dollars/);
  assert.doesNotMatch(text, /market prices/);
});

test("the class of a regime stands with the year it is for and what it means", () => {
  const text = recordOf({ vdem_row: resolved("vdem_row", { sourceId: "vdem", factValue: "Liberal Democracy", factValueNumeric: 9, upstreamVintageLabel: "V-Dem v14 (via QoG CS Jan26)" }) }, { isState: true });
  assert.match(text, /Liberal democracy .*V-Dem’s class for 2022 or the nearest year with data/);
  assert.match(text, /Elections are free and fair, and the law, the courts, and the legislature/);
});

test("a state without a class says so, and says when the gap is Civica's", () => {
  assert.match(recordOf({}, { isState: true, iso3: "SDN" }), /No V-Dem class on record .*V-Dem classes Sudan too, but the class is missing from Civica’s record\./);
  assert.doesNotMatch(recordOf({}, { isState: true, iso3: "AND" }), /missing from Civica/);
  assert.doesNotMatch(recordOf({}), /V-Dem/);
});
