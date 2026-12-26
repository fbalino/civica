import assert from "node:assert/strict";
import test from "node:test";

import { currentParty, type PartyMembership } from "./party-membership";

const TODAY = "2026-12-25";
const read = (memberships: PartyMembership[], hasSeats?: (party: string) => boolean) => currentParty(memberships, TODAY, hasSeats);

test("the preferred statement is the party of today, whatever stands beside it and in whichever order", () => {
  const [old, now] = [{ party: "Old Party" }, { party: "New Party", preferred: true, from: "2013-10-11" }];
  assert.deepEqual([read([old, now]), read([now, old])], ["New Party", "New Party"]);
});

test("of several open ones the last to begin is meant, and of several without a date none", () => {
  assert.equal(read([{ party: "First", from: "1994" }, { party: "Second", from: "2021-07" }, { party: "Undated" }]), "Second");
  assert.equal(read([{ party: "Green List" }, { party: "Broad Party" }]), null);
  assert.equal(read([{ party: "Green List", from: "2020" }, { party: "Broad Party", from: "2020" }]), null);
  // The same party in two statements is one party.
  assert.equal(read([{ party: "Green List" }, { party: "Green List" }]), "Green List");
});

test("a membership that ended, and a party that did, are of no day after", () => {
  assert.equal(read([{ party: "Green List", until: "1999" }]), null);
  assert.equal(read([{ party: "Green List", until: "unknown" }, { party: "Broad Party" }]), "Broad Party");
  assert.equal(read([{ party: "Green List", partyEnded: "2012-01-01" }, { party: "Broad Party" }]), "Broad Party");
  assert.equal(read([{ party: "Green List", partyEnded: "2030-01-01" }]), "Green List");
  assert.equal(read([]), null);
});

test("one party among several undated ones that holds seats is taken, and two are not", () => {
  const both = [{ party: "Dormant Party" }, { party: "Broad Party" }];
  assert.equal(read(both, (party) => party === "Broad Party"), "Broad Party");
  assert.equal(read(both, () => true), null);
});
