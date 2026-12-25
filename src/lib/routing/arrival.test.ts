import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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

test("Next.js reports to it, and a country asks it after its page has been placed", () => {
  assert.match(readFileSync("src/instrumentation-client.ts", "utf8"), /noteNavigation as onRouterTransitionStart/);
  // Effects run in the order of the layout: before the page, Next would have the last word.
  assert.match(readFileSync("src/app/(reader)/country/[slug]/layout.tsx", "utf8"), /\{children\}\s*<OpenAtTheName \/>/);
});
