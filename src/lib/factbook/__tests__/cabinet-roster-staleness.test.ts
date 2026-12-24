import assert from "node:assert/strict";
import test from "node:test";

import {
  CABINET_ROSTER_STALE_DAYS,
  isCabinetRosterStale,
} from "../cabinet-roster";

const NOW = new Date("2026-12-13T00:00:00Z");

test("isCabinetRosterStale flags rosters strictly older than 365 days", () => {
  assert.equal(CABINET_ROSTER_STALE_DAYS, 365);
  assert.equal(isCabinetRosterStale("2026-06-01", NOW), false);
  // Exact 365-day boundary is not stale yet (> maxAgeDays * 86_400_000).
  assert.equal(isCabinetRosterStale("2025-12-13", NOW), false);
  assert.equal(isCabinetRosterStale("2025-12-12", NOW), true);
  assert.equal(isCabinetRosterStale("2024-01-15", NOW), true);
});

test("isCabinetRosterStale returns false for null, empty, or malformed dates", () => {
  assert.equal(isCabinetRosterStale(null, NOW), false);
  assert.equal(isCabinetRosterStale(undefined, NOW), false);
  assert.equal(isCabinetRosterStale("", NOW), false);
  assert.equal(isCabinetRosterStale("2025/12/01", NOW), false);
  assert.equal(isCabinetRosterStale("2025-02-30", NOW), false);
});
