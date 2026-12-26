import assert from "node:assert/strict";
import test from "node:test";

import { bucketForChamber } from "./electoral-systems";
import { IPU_FAMILY_LABEL, IPU_SUBTYPE_LABEL, otherSystemAtVote, systemInWords, systemLabel, systemOfVote, type StoredSystem } from "./system-names";

/** Invented chambers, in IPU Parline's terms. */
const MIXED_FROM_LISTS: StoredSystem = { family: "mixed_system", subsystem: "list_proportional_representation_list_pr" };
const LISTS_FROM_MIXED: StoredSystem = { family: "proportional_representation", subsystem: "parallel_systems" };
const LISTS: StoredSystem = { family: "proportional_representation", subsystem: "list_proportional_representation_list_pr" };

test("a kind that belongs to another family is never named: the family stands alone on every page", () => {
  assert.equal(systemLabel(MIXED_FROM_LISTS), "Mixed system");
  assert.equal(systemLabel(LISTS_FROM_MIXED), "Proportional Representation");
  // The label of the vote was copied from the kind. "Elected by party-list proportional representation" was the claim.
  assert.equal(systemInWords(systemOfVote("List PR", MIXED_FROM_LISTS)!), "a mixed system");
  assert.equal(systemInWords(systemOfVote("Parallel (MMM)", LISTS_FROM_MIXED)!), "proportional representation");
  assert.deepEqual([bucketForChamber(MIXED_FROM_LISTS.family, MIXED_FROM_LISTS.subsystem), bucketForChamber(LISTS_FROM_MIXED.family, LISTS_FROM_MIXED.subsystem)], ["mixed", "pr"]);
});

test("a kind that fits its family is named, and a vote held under another rule keeps its own", () => {
  assert.equal(systemOfVote("List PR", LISTS), "List PR");
  assert.equal(systemOfVote("First Past the Post", MIXED_FROM_LISTS), "First Past the Post");
  assert.equal(systemOfVote("List PR", undefined), "List PR");
  assert.equal(systemOfVote(null, LISTS), null);
  assert.equal(systemLabel({ family: "plurality_majority", subsystem: null }), "Plurality / Majority");
  assert.equal(systemLabel({ family: null, subsystem: null }), null);
});

test("no chamber is called by a kind its family rules out, whatever pair the source gives", () => {
  for (const family of Object.keys(IPU_FAMILY_LABEL)) {
    for (const subsystem of Object.keys(IPU_SUBTYPE_LABEL)) {
      const label = systemLabel({ family, subsystem })!;
      if (family === "mixed_system") assert.ok(["Mixed system", "Parallel (MMM)", "Mixed-Member Proportional"].includes(label), `${family}, ${subsystem}: ${label}`);
      else assert.ok(!["Mixed system", "Parallel (MMM)", "Mixed-Member Proportional"].includes(label), `${family}, ${subsystem}: ${label}`);
      assert.doesNotMatch(systemInWords(label), /undefined|null|\(|\//);
    }
  }
});

test("a rule newer than the vote is told apart from the one the Factbook gives for that vote", () => {
  assert.equal(otherSystemAtVote("List PR", "mixed system"), "mixed system");
  assert.equal(otherSystemAtVote("Parallel (MMM)", "mixed system"), null);
  assert.equal(otherSystemAtVote("Mixed system", "mixed system"), null);
  assert.equal(otherSystemAtVote("First Past the Post", "Plurality/majority"), null);
  assert.deepEqual([otherSystemAtVote(null, "mixed system"), otherSystemAtVote("List PR", null), otherSystemAtVote("List PR", "20 members directly elected")], [null, null, null]);
});
