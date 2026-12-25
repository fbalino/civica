import assert from "node:assert/strict";
import test from "node:test";

import { latestArrival, noteNavigation, opensAtTop } from "./arrival";

test("a page the browser loaded is left where the browser put it", () => {
  assert.equal(latestArrival(), null);
  assert.equal(opensAtTop(latestArrival()), false);
});

test("a link from elsewhere opens a country at its name", () => {
  noteNavigation("/country/uruguay", "push");
  assert.equal(opensAtTop(latestArrival()), true);
  noteNavigation("/country/uruguay", "replace");
  assert.equal(opensAtTop(latestArrival()), true);
});

test("Back and Forward return to where the reader was", () => {
  noteNavigation("/country/uruguay", "traverse");
  assert.equal(opensAtTop(latestArrival()), false);
});

test("a link to a section opens on that section", () => {
  noteNavigation("http://localhost:3000/country/uruguay#legislature", "push");
  assert.equal(opensAtTop(latestArrival()), false);
});
