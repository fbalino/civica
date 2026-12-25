import assert from "node:assert/strict";
import test from "node:test";

import { absenceInWords, billsFinding, conditionsFinding, editionInWords, intervalFinding, medianFinding, membershipFinding, tenureFinding } from "./data-findings";

test("the evidence headline prints the publisher's figure with its own range", () => {
  assert.equal(
    intervalFinding([{ publisher: "V-Dem", measure: "the Liberal Democracy Index", value: 0.792, low: 0.746, high: 0.843, digits: 3 }]),
    "V-Dem puts the Liberal Democracy Index at 0.792, somewhere from 0.746 to 0.843",
  );
  assert.equal(
    intervalFinding([{ publisher: "The World Bank", measure: "Voice and Accountability", value: 1.25, low: 0.91, high: 1.59, digits: 2 }]),
    "The World Bank puts Voice and Accountability at 1.25, somewhere from 0.91 to 1.59",
  );
  assert.equal(intervalFinding([]), null);
});

test("a country is set against the median without a verdict, over the measures that cover it", () => {
  const values = [1, 2, 3, 4, 5];
  assert.equal(medianFinding([{ own: 5, values }, { own: 4, values }, { own: 4, values }]), "Higher than the median state on all three measures");
  assert.equal(medianFinding([{ own: 1, values }, { own: 2, values }]), "Lower than the median state on both measures");
  assert.equal(medianFinding([{ own: 5, values }, { own: 1, values }, { own: 3, values }, { own: null, values }]), "Against the median state: higher on one, lower on one and the same on one");
  assert.equal(medianFinding([{ own: 5, values }, { own: null, values }]), "Higher than the median state on the one measure that covers it");
  // The median of an even count lies between the middle two.
  assert.equal(medianFinding([{ own: 2.4, values: [1, 2, 3, 4] }, { own: 2.4, values: [1, 2, 3, 4] }]), "Lower than the median state on both measures");
  assert.equal(medianFinding([{ own: null, values }]), null);
});

test("memberships are counted as records, because the lists are partial", () => {
  assert.equal(membershipFinding("Germany", 13, 3), "Civica has 13 memberships on record for Germany, three of them as a founder");
  assert.equal(membershipFinding("United States", 1, 0), "Civica has 1 membership on record for the United States");
  assert.equal(membershipFinding("Palau", 1, 1), "Civica has 1 membership on record for Palau, as a founder");
  assert.equal(membershipFinding("Palau", 2, 2), "Civica has 2 memberships on record for Palau, all as a founder");
  assert.equal(membershipFinding("Kosovo", 0, 0), "No current membership of Kosovo is on record");
});

test("nobody is called longer in office than somebody who started the same day", () => {
  const person = (name: string, start: string) => ({ name, start });
  assert.equal(tenureFinding([person("Ada", "2025-04-01"), person("Ben", "2025-04-01")]), "Both took office on April 1, 2025");
  assert.equal(tenureFinding([person("Ben", "2025-05-06"), person("Ada", "2017-03-19")]), "Ada has been in office longer, since March 2017");
  assert.equal(tenureFinding([person("Ada", "2024-05-01"), person("Ben", "2024-05-20")]), "Ada has been in office longer, since May 1, 2024");
  assert.equal(tenureFinding([person("Ada", "2020-01-01"), person("Ben", "2020-01-01"), person("Cleo", "2022-01-01")]), "Ada and Ben have been in office longest, since January 2020");
  assert.equal(tenureFinding([person("Ada", "2020-01-01")]), "Ada has been in office since January 2020");
  assert.equal(tenureFinding([]), null);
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

test("the quarter a figure was taken in is never printed as the year it describes", () => {
  assert.equal(editionInWords("undp_hdi release represented by 2023-Q4"), "as held at the end of 2023");
  assert.equal(editionInWords("undp_hdi release represented by 2023-Q2"), "as held in quarter 2 of 2023");
  assert.equal(editionInWords("World Bank API indicators 2020:2024; capture 67e5"), null);
});

test("an import's own note never reaches a reader", () => {
  for (const note of ["World Bank returned no non-null observation in the requested period.", "source_no_observation_for_jurisdiction_period"]) assert.equal(absenceInWords(note), "The publisher has no figure for this place in these years");
  assert.equal(absenceInWords("Withheld by the publisher."), "Withheld by the publisher");
  assert.equal(absenceInWords(null), null);
});

test("the bills headline counts the ones enacted, and never a bill whose stage is unknown", () => {
  assert.equal(billsFinding([4, 4, 1, null], 4), "2 of the 4 latest bills have been enacted");
  assert.equal(billsFinding([4, 1], 4), "1 of the 2 latest bills has been enacted");
  assert.equal(billsFinding([0, null], 4), "None of the 2 latest bills has been enacted");
  assert.equal(billsFinding([4], 4), "The latest bill has been enacted");
});
