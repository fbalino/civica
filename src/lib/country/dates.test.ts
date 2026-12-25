import assert from "node:assert/strict";
import test from "node:test";

import { daysAsHere } from "./dates";

test("the Factbook's days are turned, alone, in pairs, and in ranges; names keep theirs", () => {
  assert.equal(daysAsHere("25 August 1825 (from Brazil)"), "August 25, 1825 (from Brazil)");
  assert.equal(daysAsHere("night of 14-15 May 1811, so both"), "night of May 14–15, 1811, so both");
  assert.equal(daysAsHere("14 and 21 November 2021"), "November 14 and 21, 2021");
  assert.equal(daysAsHere("1 May 2024 to 3 June 2024"), "May 1, 2024 to June 3, 2024");
  assert.equal(daysAsHere("dissolved on 6 August and swore in"), "dissolved on August 6 and swore in");
  assert.equal(daysAsHere("the 26 July Movement and the 14 February coalition"), "the 26 July Movement and the 14 February coalition");
  assert.equal(daysAsHere("elected 5 May representatives"), "elected May 5 representatives");
});
