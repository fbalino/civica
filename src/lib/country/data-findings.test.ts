import assert from "node:assert/strict";
import test from "node:test";

import { billsFinding, conditionsFinding, intervalFinding, medianFinding } from "./data-findings";

test("the evidence headline prints the publisher's figure with its own range", () => {
  assert.equal(
    intervalFinding([{ publisher: "V-Dem", measure: "Liberal Democracy Index", value: 0.792, low: 0.746, high: 0.843, digits: 3 }]),
    "V-Dem puts the Liberal Democracy Index at 0.792, somewhere from 0.746 to 0.843",
  );
  assert.equal(intervalFinding([]), null);
});

test("a country is set against the median without a verdict, over the measures that cover it", () => {
  const values = [1, 2, 3, 4, 5];
  assert.equal(medianFinding("Chile", [{ own: 5, values }, { own: 4, values }, { own: 4, values }]), "Chile’s figures are higher than the median state’s on all three measures");
  assert.equal(medianFinding("Chile", [{ own: 1, values }, { own: 2, values }]), "Chile’s figures are lower than the median state’s on both measures");
  assert.equal(medianFinding("Chile", [{ own: 5, values }, { own: 1, values }, { own: 3, values }, { own: null, values }]), "Against the median state, Chile’s figure is higher on one, lower on one and the same on one");
  assert.equal(medianFinding("Nauru", [{ own: 5, values }, { own: null, values }]), "Nauru’s figure is higher than the median state’s on the one measure that covers it");
  // The median of an even count lies between the middle two.
  assert.equal(medianFinding("Chile", [{ own: 2.4, values: [1, 2, 3, 4] }, { own: 2.4, values: [1, 2, 3, 4] }]), "Chile’s figures are lower than the median state’s on both measures");
  assert.equal(medianFinding("Vatican", [{ own: null, values }]), null);
});

test("the conditions headline says up, down or neither, and gives each year it needs", () => {
  const growth = (nativeValue: number | null, referenceYear = 2024) => ({ componentId: "gdp_growth", nativeValue, nativeUnit: "percent_annual_change", referenceYear });
  const inflation = (nativeValue: number | null, referenceYear = 2024) => ({ componentId: "inflation", nativeValue, nativeUnit: "percent_annual_change", referenceYear });
  assert.equal(conditionsFinding([growth(-0.5), inflation(2.26)]), "The economy shrank 0.5% in 2024, and prices rose 2.26%");
  assert.equal(conditionsFinding([growth(3.1, 2023), inflation(-0.2)]), "The economy grew 3.1% in 2023, and prices fell 0.2% in 2024");
  assert.equal(conditionsFinding([growth(0)]), "The economy did not grow in 2024");
  assert.equal(conditionsFinding([growth(null), inflation(4)]), "Prices rose 4% in 2024");
  assert.equal(conditionsFinding([growth(null)]), null);
});

test("the bills headline counts the ones enacted, and never a bill whose stage is unknown", () => {
  assert.equal(billsFinding([4, 4, 1, null], 4), "2 of the 4 latest bills have been enacted");
  assert.equal(billsFinding([4, 1], 4), "1 of the 2 latest bills has been enacted");
  assert.equal(billsFinding([0, null], 4), "None of the 2 latest bills has been enacted");
  assert.equal(billsFinding([4], 4), "The latest bill has been enacted");
});
