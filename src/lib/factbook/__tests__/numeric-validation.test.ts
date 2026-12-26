import assert from "node:assert/strict";
import test from "node:test";
import { parseFactbookNumeric, validateFactNumeric } from "../numeric-validation";
import { getFactKey, type FactKeyDefinition } from "../reconcile/fact-keys";
import { isWithinFactEnvelope } from "../reconcile/etl-runner";
import { resolveFromRows } from "../reconcile/resolver";
import type { FactRow } from "../reconcile/types";

function sampleRow(factKey: string, value: number): FactRow {
  return {
    id: `row-${factKey}-${value}`,
    jurisdictionId: "jur-1",
    factKey,
    factGroup: "B",
    category: "economy",
    sourceId: "cia_factbook",
    sourceUrl: null,
    wikidataQid: null,
    wikidataPid: null,
    wikidataRank: null,
    references: null,
    factValue: String(value),
    factValueNumeric: value,
    factUnit: "%",
    factYear: 2024,
    valueJson: null,
    asOf: "2024-01-01",
    dataVintageYear: null,
    retrievedAt: "2026-01-23T00:00:00Z",
    upstreamVintageLabel: null,
    methodologyVersion: "v0.1-beta",
    status: "active",
    statusReason: null,
    sourceNote: null,
    valueType: "measured",
    growthMethodology: null,
  };
}

test("microstate-scale values remain valid", () => {
  for (const [key, value] of [
    ["population_total", 50],
    ["population_total", 593],
    ["population_total", 1000],
    ["population_total", 1815],
    ["population_total", 2453],
    ["area_total_km2", 0.44],
    ["gdp_ppp_usd_billions", 0.007711583],
  ] as const) {
    assert.deepEqual(validateFactNumeric(key, value), { accepted: true, reason: null });
  }
});

test("catastrophic and missing numeric candidates fail closed", () => {
  assert.equal(validateFactNumeric("military_expenditure_pct_gdp", 2_010_000_000_000).accepted, false);
  assert.equal(validateFactNumeric("military_expenditure_pct_gdp", null).accepted, false);
});

test("a prose year cannot borrow a later billion scale", () => {
  const prose = "between 2010 and 2020, military expenditures were 20-30% of GDP; spending ranged from $7 billion to $11 billion";
  assert.equal(parseFactbookNumeric(prose, "% of GDP").value, null);
});

test("ordinary leading quantities retain attached scale and year", () => {
  assert.deepEqual(parseFactbookNumeric("$18.7 million (2023 est.)", "$"), {
    value: 18_700_000,
    unit: "$",
    year: 2023,
    note: "(2023 est.)",
  });
  assert.equal(parseFactbookNumeric("2.4% (2024 est.)", "%").value, 2.4);
});

test("explicit negative percent bounds override the general [-1, 101] fallback across all three checkers", () => {
  const validNegativeCases: Array<[string, number]> = [
    ["gdp_growth_rate", -2.0], // Ecuador 2024 recession
    ["gdp_growth_rate", -3.5],
    ["gdp_growth_rate", -50],
    ["gdp_real_growth_rate", -3.5],
    ["gdp_real_growth_rate", -50],
    ["population_growth_rate", -1.8],
    ["population_growth_rate", -10],
  ];

  for (const [key, value] of validNegativeCases) {
    const def = getFactKey(key)!;
    assert.deepEqual(
      validateFactNumeric(key, value),
      { accepted: true, reason: null },
      `validateFactNumeric wrongly rejected ${key}=${value}`,
    );
    assert.equal(
      isWithinFactEnvelope(def, value),
      true,
      `isWithinFactEnvelope wrongly rejected ${key}=${value}`,
    );
    const resolved = resolveFromRows([sampleRow(key, value)], def);
    assert.equal(
      resolved.canonical?.factValueNumeric,
      value,
      `resolver wrongly rejected ${key}=${value}`,
    );
  }
});

test("out-of-bounds and non-finite values remain rejected across all three checkers", () => {
  const invalidCases: Array<[string, number]> = [
    ["gdp_growth_rate", -50.1],
    ["gdp_growth_rate", 50.1],
    ["gdp_real_growth_rate", -50.1],
    ["gdp_real_growth_rate", 50.1],
    ["population_growth_rate", -10.1],
    ["population_growth_rate", 15.1],
    ["military_expenditure_pct_gdp", -0.1],
    ["military_expenditure_pct_gdp", 100.1],
    ["unemployment_rate_pct", -1.1],
    ["unemployment_rate_pct", 101.1],
    ["literacy_rate", -1.1],
    ["literacy_rate", 101.1],
  ];

  for (const [key, value] of invalidCases) {
    const def = getFactKey(key)!;
    assert.equal(
      validateFactNumeric(key, value).accepted,
      false,
      `validateFactNumeric wrongly accepted ${key}=${value}`,
    );
    assert.equal(
      isWithinFactEnvelope(def, value),
      false,
      `isWithinFactEnvelope wrongly accepted ${key}=${value}`,
    );
    const resolved = resolveFromRows([sampleRow(key, value)], def);
    assert.equal(
      resolved.canonical,
      null,
      `resolver wrongly accepted ${key}=${value}`,
    );
  }

  const gdpDef = getFactKey("gdp_real_growth_rate")!;
  assert.equal(isWithinFactEnvelope(gdpDef, Number.NaN), false);
  assert.equal(isWithinFactEnvelope(gdpDef, Number.POSITIVE_INFINITY), false);
});

test("omitted percent and year bounds fall back to [-1, 101] and [1500, 2100] in etl-runner and resolver alike", () => {
  const defaultPercentDef: FactKeyDefinition = {
    key: "ad_hoc_percent",
    group: "B",
    category: "economy",
    label: "Ad-hoc percent",
    envelope: { isPercent: true },
  };
  assert.equal(isWithinFactEnvelope(defaultPercentDef, 50), true);
  assert.equal(isWithinFactEnvelope(defaultPercentDef, -2), false);
  assert.equal(isWithinFactEnvelope(defaultPercentDef, 102), false);
  assert.equal(resolveFromRows([sampleRow("ad_hoc_percent", -2)], defaultPercentDef).canonical, null);
  assert.equal(resolveFromRows([sampleRow("ad_hoc_percent", 102)], defaultPercentDef).canonical, null);
  assert.equal(resolveFromRows([sampleRow("ad_hoc_percent", 50)], defaultPercentDef).canonical?.factValueNumeric, 50);

  const defaultYearDef: FactKeyDefinition = {
    key: "ad_hoc_year",
    group: "A",
    category: "identity",
    label: "Ad-hoc year",
    envelope: { isYear: true },
  };
  assert.equal(isWithinFactEnvelope(defaultYearDef, 1995), true);
  assert.equal(isWithinFactEnvelope(defaultYearDef, 1499), false);
  assert.equal(isWithinFactEnvelope(defaultYearDef, 2101), false);
  assert.equal(resolveFromRows([sampleRow("ad_hoc_year", 1499)], defaultYearDef).canonical, null);
  assert.equal(resolveFromRows([sampleRow("ad_hoc_year", 2101)], defaultYearDef).canonical, null);
});
