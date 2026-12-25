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

test("the record calls GDP per person what its series is, and says in whose dollars", () => {
  const factKey = "gdp_per_capita_usd";
  const def = getFactKey(factKey)!;
  const row = {
    id: "row", jurisdictionId: "sample", factKey, factGroup: def.group, category: def.category, sourceId: "world_bank",
    sourceUrl: "https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.CD", references: [{ url: "https://www.worldbank.org/" }],
    factValue: null, factValueNumeric: 38_315, factYear: 2025, asOf: "2025-01-01", dataVintageYear: null, retrievedAt: "2026-10-02T00:00:00Z",
    status: "active", valueType: "measured", growthMethodology: null, methodologyVersion: "v0.3-beta",
  } as unknown as FactRow;
  const output: ResolverOutput = { jurisdictionId: "sample", jurisdictionIso3: null, factKey, isDisputed: false, ...resolveFromRows([row], def, null) };
  const text = renderToStaticMarkup(
    recordSection(
      {
        name: "Sampleland", iso2: null, official: null, status: { includeInSovereignStateCounts: false } as never, government: null,
        sentence: { text: "Home to people.", ofFactbook: false }, people: null, facts: { [factKey]: output },
        panels: new Map([[factKey, buildFactSourcePanel(factKey, output)]]), compared: new Set(), method: "v0.3 beta",
        pictures: { bounds: null, mapImages: [], photos: [], has3D: false },
      },
      (() => []) as unknown as Cite,
    ),
  ).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.equal(factTitle(factKey), "GDP per person (PPP)");
  assert.match(text, /GDP per person \(PPP\) .*\$38,315 .*World Bank, 2025, in current international dollars/);
  assert.doesNotMatch(text, /market prices/);
});
