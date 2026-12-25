import assert from "node:assert/strict";
import test from "node:test";

import { readFactbookDate, readFactbookSeats } from "./factbook-fields";

test("reads only plain dates, no more exactly than they are printed", () => {
  assert.equal(readFactbookDate("10 August 2027"), "2027-08-10");
  assert.equal(readFactbookDate("June 2027"), "2027-06");
  assert.equal(readFactbookDate("5 Sep 2025"), "2025-09-05");
  assert.equal(readFactbookDate("2027"), 2027);
  assert.equal(readFactbookDate("28 February 2027; note - the date was moved"), "2027-02-28");
  for (const vague of ["by January 2028", "fall 2026", "NA", "October 2028, with inauguration in January 2029", "no new date has been set for elections"]) {
    assert.equal(readFactbookDate(vague), null, vague);
  }
});

test("a seat count comes with the Factbook's own words on how the seats are filled", () => {
  assert.deepEqual(readFactbookSeats("3000 (all indirectly elected)"), { total: 3000, how: "All indirectly elected" });
  assert.deepEqual(readFactbookSeats("99"), { total: 99, how: null });
  assert.equal(readFactbookSeats("NA"), null);
  assert.equal(readFactbookSeats(null), null);
});
