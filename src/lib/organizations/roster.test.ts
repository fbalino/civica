import assert from "node:assert/strict";
import test from "node:test";

import {
  getMemberCount,
  ORGANIZATIONS,
} from "@/lib/data/international-organizations";
import { membershipWithoutRow, organizationRoster } from "./roster";

test("a roster is called complete only when it names every published member", () => {
  for (const org of ORGANIZATIONS) {
    const roster = organizationRoster(org.id);
    const current = roster.members.filter((m) => m.status === "current");
    assert.equal(
      new Set(current.map((m) => m.countryId)).size,
      current.length,
      `${org.id}: duplicate member`,
    );
    if (roster.coverage === "complete") {
      assert.equal(current.length, getMemberCount(org.id), org.id);
    }
  }
});

test("the UN roster lists all 193 members without inventing accession years", () => {
  const roster = organizationRoster("un");
  assert.equal(roster.coverage, "complete");
  assert.equal(roster.members.length, 193);
  const algeria = roster.members.find((m) => m.countryId === "dza");
  assert.deepEqual(algeria, {
    countryId: "dza",
    joinYear: null,
    role: null,
    status: "current",
    endYear: null,
  });
  assert.equal(roster.members.some((m) => m.countryId === "twn"), false);
});

test("a missing row means non-membership only under a complete roster", () => {
  assert.equal(membershipWithoutRow("united-nations", "DZA"), "member");
  assert.equal(membershipWithoutRow("united-nations", "VAT"), "not_a_member");
  assert.equal(membershipWithoutRow("european-union", "CHE"), "not_a_member");
  assert.equal(membershipWithoutRow("ecowas", "MLI"), "not_a_member");
  // Selected rosters: the WHO, NATO and OECD lists here are partial.
  assert.equal(membershipWithoutRow("who", "DZA"), "not_recorded");
  assert.equal(membershipWithoutRow("nato", "ISL"), "not_recorded");
  assert.equal(membershipWithoutRow("european-union", null), "not_recorded");
  assert.equal(membershipWithoutRow("unknown-body", "FRA"), "not_recorded");
});

test("a roster names the release behind it, and the UN list claims none", () => {
  assert.deepEqual(organizationRoster("ecowas").release, {
    sourceId: "civica_organization_roster_v1",
    version: "organization-membership-release/2026-07-v1",
  });
  // That release holds 23 of the 193 names; the rest come from the UN's page.
  assert.equal(organizationRoster("un").release, null);
});
