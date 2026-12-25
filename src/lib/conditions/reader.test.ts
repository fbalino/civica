import assert from "node:assert/strict";
import test from "node:test";

import type { ConditionsPublicCalculation, ConditionsPublicComponent } from "./public-release";
import { CONDITIONS_MEASURES, editionInWords, heldFigures, measureFinding, releaseCountries, releaseGaps, seriesCode, yearsHeld } from "./reader";

const component = (componentId: string, nativeValue: number | null, referenceYear: number | null = 2024) => ({ componentId, nativeValue, referenceYear }) as ConditionsPublicComponent;
const calculation = (countryName: string, dimension: ConditionsPublicCalculation["dimension"], components: ConditionsPublicComponent[]) =>
  ({ countryName, countrySlug: countryName.toLowerCase(), dimension, components }) as unknown as ConditionsPublicCalculation;

const countries = releaseCountries({
  calculations: [
    calculation("Arvenia", "economic_stability", [component("inflation", 2), component("unemployment", 5)]),
    calculation("Arvenia", "human_development", [component("hdi", 0.9, 2023)]),
    calculation("Brask", "economic_stability", [component("inflation", null, null), component("unemployment", 9, 2022)]),
    calculation("Tamm", "economic_stability", [component("inflation", 0), component("unemployment", 7)]),
  ],
});
const measure = (id: string) => CONDITIONS_MEASURES.find((candidate) => candidate.id === id)!;

test("a country's calculations stand in one row", () => {
  assert.deepEqual(countries.map(({ slug }) => slug), ["arvenia", "brask", "tamm"]);
  assert.deepEqual(Object.keys(countries[0].components).sort(), ["hdi", "inflation", "unemployment"]);
});

test("a missing figure is a gap, and zero is a figure", () => {
  assert.deepEqual(heldFigures(countries, "inflation").map(({ name, value }) => [name, value]), [["Arvenia", 2], ["Tamm", 0]]);
});

test("the years of the figures are stated, the commonest first", () => {
  assert.equal(yearsHeld(heldFigures(countries, "unemployment")), "The figures are for 2024 in 2 countries and 2022 in 1.");
  assert.equal(yearsHeld(heldFigures(countries, "hdi")), "All figures are for 2023.");
});

test("a finding holds for at least half of the countries, ends included", () => {
  assert.equal(measureFinding(measure("unemployment"), heldFigures(countries, "unemployment")), "In half of the countries 7.0% of the labor force or less is out of work");
  assert.equal(measureFinding(measure("global_peace_index"), []), "Global Peace Index: no figures in this release");
});

test("gaps are counted against the release's own countries, and an unplaced country is not dropped", () => {
  const { groups } = releaseGaps(countries, { arvenia: "Europe", brask: "Europe", tamm: null });
  assert.deepEqual(groups.map(({ label, size, held }) => [label, size, held.inflation, held.hdi]), [
    ["Europe", 2, 1, 1],
    ["Not placed", 1, 1, 0],
  ]);
});

test("an edition is named without the pipeline's shorthand", () => {
  assert.equal(editionInWords("undp_hdi release represented by 2023-Q4"), "The edition current in quarter 4 of 2023");
  assert.equal(editionInWords(`World Bank API indicators 2020:2024; capture 67e55f3f5f94${"0".repeat(52)}`), "World Bank API indicators 2020 to 2024, file checksum 67e55f3f5f94");
  assert.equal(seriesCode("FP.CPI.TOTL.ZG"), "FP.CPI.TOTL.ZG");
  assert.equal(seriesCode("GPI_SCORE"), null);
});
