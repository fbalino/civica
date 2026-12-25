import assert from "node:assert/strict";
import test from "node:test";

import { readFactbookSeats } from "./factbook-fields";

test("a seat count comes with the Factbook's own words on how the seats are filled", () => {
  assert.deepEqual(readFactbookSeats("3000 (all indirectly elected)"), { total: 3000, how: "All indirectly elected" });
  assert.deepEqual(readFactbookSeats("99"), { total: 99, how: null });
  assert.equal(readFactbookSeats("NA"), null);
  assert.equal(readFactbookSeats(null), null);
});
