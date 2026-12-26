import assert from "node:assert/strict";
import test from "node:test";

import { formatChartDate } from "@/lib/charts/format";
import { daysAsHere, writtenDate } from "./dates";

test("the Factbook's days are turned, alone, in pairs, and in ranges; names keep theirs", () => {
  assert.equal(daysAsHere("25 August 1825 (from Brazil)"), "August 25, 1825 (from Brazil)");
  assert.equal(daysAsHere("night of 14-15 May 1811, so both"), "night of May 14–15, 1811, so both");
  assert.equal(daysAsHere("14 and 21 November 2021"), "November 14 and 21, 2021");
  assert.equal(daysAsHere("1 May 2024 to 3 June 2024"), "May 1, 2024 to June 3, 2024");
  assert.equal(daysAsHere("dissolved on 6 August and swore in"), "dissolved on August 6 and swore in");
  assert.equal(daysAsHere("the 26 July Movement and the 14 February coalition"), "the 26 July Movement and the 14 February coalition");
  assert.equal(daysAsHere("elected 5 May representatives"), "elected May 5 representatives");
});

test("writtenDate and formatChartDate agree on every valid year, month, and day", () => {
  const validGrid = [
    "0001", "0050", "0099", "0999", "1000", "1776", "1900", "1970", "1999", "2000", "2024", "2026", "9999",
    "0001-01", "0050-06", "0999-12", "1900-02", "1970-01", "2000-02", "2024-02", "2026-08", "2026-12",
    "0001-01-01", "0050-06-09", "0999-12-31", "1900-02-28", "1970-01-01", "2000-02-29", "2024-02-29", "2026-01-01", "2026-08-13", "2026-12-31",
  ];
  for (const input of validGrid) {
    assert.equal(formatChartDate(input), writtenDate(input), input);
  }

  // formatChartDate stays strict on impossible dates and timestamps; writtenDate stays safe for stored timestamps.
  assert.throws(() => formatChartDate("2026-02-30"), RangeError);
  assert.throws(() => formatChartDate("2026-13"), RangeError);
  assert.throws(() => formatChartDate("2026-07-08T23:05:00Z"), RangeError);
  assert.equal(writtenDate("2026-07-08T23:05:00Z"), "July 8, 2026");
  assert.equal(writtenDate("bad"), "Date unavailable");
});
