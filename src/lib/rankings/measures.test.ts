import assert from "node:assert/strict";
import test from "node:test";

import type { RankingCountryRow } from "@/lib/db/queries-rankings";
import { inWords, measured, measureSources, placeOf, printed, rankingFinding, rankingMeasure, RANKING_MEASURES } from "./measures";

const row = (name: string, metrics: Record<string, [value: number, source: string, retrievedAt?: string]>): RankingCountryRow => ({
  slug: name.toLowerCase(),
  name,
  iso2: null,
  metrics: Object.fromEntries(Object.entries(metrics).map(([id, [value, source, retrievedAt = null]]) => [id, { value, source, retrievedAt }])),
});

const rows = [
  row("Arvenia", { population: [48_200_000, "cia_factbook", "2026-01-02"], literacy_rate: [100, "unesco_uis"] }),
  row("Brask", { population: [900, "cia_factbook", "2026-02-02"], literacy_rate: [100, "unesco_uis"] }),
  row("Tamm", { population: [2_000_000, "worldbank_wdi"], literacy_rate: [100, "unesco_uis"] }),
  row("Dellmark", { literacy_rate: [41.24, "unesco_uis"] }),
];

test("a finding names both ends in words and counts a shared end", () => {
  assert.equal(rankingFinding(rankingMeasure("population"), measured(rows, "population")), "Population runs from 900 in Brask to 48.2 million in Arvenia");
  assert.equal(rankingFinding(rankingMeasure("literacy_rate"), measured(rows, "literacy_rate")), "Literacy runs from 41.2% in Dellmark to 100.0% in Arvenia and 2 others");
});

test("money carries its sign in the table and in a sentence", () => {
  const gdp = rankingMeasure("gdp_ppp");
  assert.equal(printed(gdp, 14_200_000_000_000), "$14.2T");
  assert.equal(inWords(gdp, 14_200_000_000_000), "$14.2 trillion");
});

test("a country without a figure is left out, never counted as zero", () => {
  assert.deepEqual(measured(rows, "population").map(({ key }) => key), ["arvenia", "brask", "tamm"]);
});

test("a column that mixes publishers says so, with the main one first and its newest reading", () => {
  assert.deepEqual(measureSources(rows, "population").map(({ source, countries, retrievedAt }) => [source, countries, retrievedAt]), [
    ["cia_factbook", 2, "2026-02-02"],
    ["worldbank_wdi", 1, null],
  ]);
  assert.equal(measureSources(rows, "literacy_rate").length, 1);
});

test("an unknown measure in the address falls back to the first", () => {
  assert.equal(rankingMeasure("civica_index").id, RANKING_MEASURES[0].id);
  assert.equal(rankingMeasure(null).id, "population");
});

test("an amount rounded down to nothing is under one, and is not where the measure begins", () => {
  const area = rankingMeasure("total_area");
  const places = [{ key: "v", name: "Vale", value: 0 }, { key: "m", name: "Mona", value: 2 }, { key: "r", name: "Rus", value: 17_098_242 }];
  assert.equal(printed(area, 0), "under 1");
  assert.equal(inWords(area, 0), "under 1\u00a0km²");
  assert.equal(rankingFinding(area, places), "Area runs from 2\u00a0km² in Mona to 17.1 million\u00a0km² in Rus");
});

test("a country's place is counted from the highest figure, and equal figures share one", () => {
  const places = [{ key: "a", name: "A", value: 5 }, { key: "b", name: "B", value: 5 }, { key: "c", name: "C", value: 3 }];
  assert.deepEqual(["a", "b", "c", "d"].map((key) => placeOf(places, key)?.place), [1, 1, 3, undefined]);
});
