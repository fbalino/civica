import assert from "node:assert/strict";
import test from "node:test";

import {
  buildGovernanceChangeResult,
  governanceChangeSelection,
  governanceChangeYears,
  type GovernanceChangeCountry,
} from "./explorer";

function country(
  slug: string,
  points: Record<number, number>,
): GovernanceChangeCountry {
  const years = Object.keys(points).map(Number);
  const firstYear = Math.min(...years);
  return {
    name: slug,
    slug,
    firstYear,
    values: Array.from(
      { length: Math.max(...years) - firstYear + 1 },
      (_, index) => points[firstYear + index] ?? null,
    ),
  };
}

function countries(
  values: Array<[string, number, number]>,
): GovernanceChangeCountry[] {
  return values.map(([slug, start, end]) =>
    country(slug, { 2010: start, 2020: end }),
  );
}

test("ranks exact-window native changes when coverage is sufficient", () => {
  const result = buildGovernanceChangeResult({
    countries: countries([
      ["a", 0.4, 0.8],
      ["b", 0.6, 0.5],
    ]),
    startYear: 2010,
    endYear: 2020,
    isInverted: false,
    minComparable: 2,
    minCoverage: 1,
  });
  assert.equal(result.status, "ranked");
  assert.deepEqual(
    result.rows.map((row) => row.jurisdictionSlug),
    ["a", "b"],
  );
});

test("inverted publisher scales reverse only the ranking direction", () => {
  const [row] = buildGovernanceChangeResult({
    countries: countries([["a", 5, 3]]),
    startYear: 2010,
    endYear: 2020,
    isInverted: true,
    minComparable: 1,
    minCoverage: 1,
  }).rows;
  assert.equal(row.rawDelta, -2);
  assert.equal(row.publisherAlignedDelta, 2);
});

test("missing endpoints exclude a country instead of becoming zero", () => {
  const result = buildGovernanceChangeResult({
    countries: [...countries([["a", 1, 2]]), country("b", { 2020: 4 })],
    startYear: 2010,
    endYear: 2020,
    isInverted: false,
    minComparable: 1,
    minCoverage: 0,
  });
  assert.equal(result.comparableJurisdictions, 1);
  assert.deepEqual(result.rows.map((row) => row.jurisdictionSlug), ["a"]);
});

test("thin exact-window coverage produces an unranked alphabetical table", () => {
  const result = buildGovernanceChangeResult({
    countries: countries([
      ["z", 1, 4],
      ["a", 1, 2],
    ]),
    startYear: 2010,
    endYear: 2020,
    isInverted: false,
    minComparable: 3,
    minCoverage: 1,
  });
  assert.equal(result.status, "no_ranking");
  assert.match(result.reason ?? "", /below the 3-country minimum/);
  assert.deepEqual(
    result.rows.map((row) => row.jurisdictionSlug),
    ["a", "z"],
  );
});

test("endpoint sensitivity exposes a direction reversal", () => {
  const [row] = buildGovernanceChangeResult({
    countries: [country("a", { 2010: 1, 2011: 3, 2019: 1, 2020: 2 })],
    startYear: 2010,
    endYear: 2020,
    isInverted: false,
    minComparable: 1,
    minCoverage: 1,
  }).rows;
  assert.equal(row.directionStable, false);
  assert.ok(row.sensitivityMin < 0);
  assert.ok(row.sensitivityMax > 0);
});

test("a query string selects a window, and invalid parts fall back to the default", () => {
  const years = governanceChangeYears([
    country("a", { 2005: 1, 2012: 1, 2024: 1 }),
    country("b", { 2014: 1, 2024: 1 }),
  ]);
  assert.deepEqual(years, [2005, 2012, 2014, 2024]);
  const select = (query: string) =>
    governanceChangeSelection(years, new URLSearchParams(query));
  assert.deepEqual(select(""), { startYear: 2014, endYear: 2024, view: "all" });
  assert.deepEqual(select("start=2005&end=2012&view=increases"), {
    startYear: 2005,
    endYear: 2012,
    view: "increases",
  });
  assert.deepEqual(select("start=2030&end=1&view=best"), select(""));
  assert.deepEqual(select("start=2024&end=2014"), {
    startYear: 2005,
    endYear: 2014,
    view: "all",
  });
  assert.equal(
    governanceChangeSelection([2024], new URLSearchParams()),
    null,
  );
});

test("the window count counts windows, not distinct differences", () => {
  const [row] = buildGovernanceChangeResult({
    countries: [country("a", { 2010: 5, 2011: 5, 2019: 5, 2020: 5 })],
    startYear: 2010,
    endYear: 2020,
    isInverted: false,
    minComparable: 1,
    minCoverage: 1,
  }).rows;
  assert.equal(row.sensitivityWindowCount, 4);
});
