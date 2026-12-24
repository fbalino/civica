import assert from "node:assert/strict";
import test from "node:test";

import { dbRowToFactRow, type CountryFactDbRow } from "../fact-row";

function baseDbRow(overrides: Partial<CountryFactDbRow> = {}): CountryFactDbRow {
  return {
    id: "row-1",
    jurisdictionId: "jur-1",
    factKey: "population_total",
    factGroup: "B",
    category: "demographics",
    sourceId: "world_bank",
    sourceUrl: "https://example.test/wb",
    wikidataQid: null,
    wikidataPid: null,
    wikidataRank: null,
    references: null,
    factValue: null,
    factValueNumeric: null,
    factUnit: "people",
    factYear: 2025,
    valueJson: null,
    valueStatus: "observed",
    valueStatusReason: null,
    asOf: "2025-01-01",
    dataVintageYear: 2025,
    retrievedAt: new Date("2026-07-01T00:00:00.000Z"),
    upstreamVintageLabel: "WDI-2025",
    methodologyVersion: "v0.1-beta",
    status: "active",
    statusReason: null,
    sourceNote: null,
    valueType: "measured",
    growthMethodology: null,
    ...overrides,
  };
}

test("dbRowToFactRow preserves non-observed valueStatus and valueStatusReason", () => {
  for (const status of [
    "missing",
    "unknown",
    "not_applicable",
    "not_observed",
    "withheld",
    "disputed",
  ] as const) {
    const row = dbRowToFactRow(
      baseDbRow({
        valueStatus: status,
        valueStatusReason: `Explicit ${status} note`,
      }),
    );
    assert.equal(row.valueStatus, status);
    assert.equal(row.valueStatusReason, `Explicit ${status} note`);
  }
});

test("dbRowToFactRow converts numeric strings, Dates, and blanks cleanly", () => {
  const row = dbRowToFactRow(
    baseDbRow({
      factValueNumeric: "12345" as unknown as number,
      valueStatus: "observed",
      valueStatusReason: "   ",
      valueType: "projected",
    }),
  );
  assert.equal(row.factValueNumeric, 12345);
  assert.equal(row.valueStatusReason, null);
  assert.equal(row.valueType, "projected");
  assert.equal(row.retrievedAt, "2026-07-01T00:00:00.000Z");
});
