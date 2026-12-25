import assert from "node:assert/strict";
import test from "node:test";

import { electionOutlook } from "@/lib/country/elections";
import { chamberContexts } from "./chamber-context";

/** An invented parliament whose next vote the Factbook, archived on January 23, 2026, expected in the given month. */
const dueIn = (month: string) => {
  const government = { "Legislative branch": { "legislature name": { text: "Parliament" }, "number of seats": { text: "100 (all directly elected)" }, "most recent election date": { text: "21 July 2019" }, "expected date of next election": { text: month } } };
  const bodies = [{ id: "house", name: "Parliament", chamberType: "lower" }];
  const elections = electionOutlook({ place: "Ardenia", rows: [], bodies, government, isOwnState: true, today: "2026-12-25", edition: "2026-01-23" });
  return { lapsed: elections.lapsed.length, due: chamberContexts({ bodies, government, elections, results: [] }).get("house")!.due };
};

test("a vote due since the Factbook's edition overtakes a chamber, and one it expected before its own edition does not", () => {
  assert.deepEqual(dueIn("October 2026"), { lapsed: 0, due: ["2026-10"] });
  assert.deepEqual(dueIn("May 2025"), { lapsed: 1, due: [] });
});
