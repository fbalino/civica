import assert from "node:assert/strict";
import test from "node:test";

import { almanacUrlTarget, buildAlmanacQuery, readAlmanacUrlState } from "./almanac-url";

test("clearing all almanac filters leaves no dangling question mark", () => {
  assert.equal(almanacUrlTarget("/country", "", ""), "/country");
  assert.equal(almanacUrlTarget("/country", "#alpha", ""), "/country#alpha");
  assert.equal(almanacUrlTarget("/country", "", "kind=states"), "/country?kind=states");
  assert.equal(almanacUrlTarget("/country", "#alpha", "kind=states&region=europe"), "/country?kind=states&region=europe#alpha");
});

test("readAlmanacUrlState round-trips filters and clears on empty search (back/forward)", () => {
  const filtered = readAlmanacUrlState("?kind=states&region=europe&f_income=High+income");
  assert.equal(filtered.kind, "states");
  assert.deepEqual([...filtered.regions], ["Europe"]);
  assert.deepEqual([...filtered.filters.income], ["High income"]);
  assert.equal(buildAlmanacQuery(filtered.kind, filtered.regions, filtered.filters), "kind=states&region=europe&f_income=High+income");

  const cleared = readAlmanacUrlState("");
  assert.equal(cleared.kind, "all");
  assert.equal(cleared.regions.size, 0);
  assert.equal(cleared.filters.region.size, 0);
  assert.equal(cleared.filters.income.size, 0);
  assert.equal(cleared.filters.regime.size, 0);
});
