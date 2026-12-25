import assert from "node:assert/strict";
import test from "node:test";

import { ORGANIZATIONS } from "@/lib/data/international-organizations";
import {
  absenceFromRoster,
  coMembers,
  countryMemberships,
  organizationRoster,
} from "./roster";

// Totals as each publisher states them, checked 2026-12-25 on the page or
// document named. A roster may be called complete only if it matches.
const PUBLISHED_TOTALS: Record<string, number> = {
  un: 193, // un.org/en/about-us/member-states
  eu: 27, // european-union.europa.eu, "EU countries"
  coe: 46, // coe.int, "Member states of the Council of Europe"
  asean: 11, // 47th ASEAN Summit Chairman's Statement, paragraph 3
  au: 55, // au.int, "Member States"
  arableague: 22, // not re-read in December 2026: the publisher page is down
  oas: 34, // oas.org, "Member States", after Nicaragua's exit
  ecowas: 12, // 15 before the exit of 29 January 2025
  gcc: 6, // gcc-sg.org, "Member States"
  g7: 7, // not re-read in December 2026: the publisher page is down
};

test("a roster is called complete only when it names every published member", () => {
  for (const org of ORGANIZATIONS) {
    const { coverage, members, memberCount } = organizationRoster(org.id);
    const current = members.filter((m) => m.status === "current");
    assert.equal(
      new Set(current.map((m) => m.countryId)).size,
      current.length,
      `${org.id}: duplicate member`,
    );
    assert.equal(coverage === "complete", org.id in PUBLISHED_TOTALS, org.id);
    if (coverage === "complete") {
      assert.equal(current.length, PUBLISHED_TOTALS[org.id], org.id);
      assert.equal(memberCount, PUBLISHED_TOTALS[org.id], org.id);
    }
  }
});

test("Timor-Leste is an ASEAN member and Nicaragua a former OAS member", () => {
  const find = (orgId: string, countryId: string) =>
    organizationRoster(orgId).members.find((m) => m.countryId === countryId);
  assert.deepEqual(find("asean", "tls"), {
    countryId: "tls",
    joinYear: 2025,
    role: null,
    status: "current",
    endYear: null,
  });
  assert.deepEqual(find("oas", "nic"), {
    countryId: "nic",
    joinYear: 1948,
    role: "founding",
    status: "withdrawn",
    endYear: 2023,
  });
});

test("a corrected roster carries the day it was checked again; others keep the release date", () => {
  assert.equal(
    organizationRoster("oas").source.retrievedAt,
    "2026-12-25T00:00:00.000Z",
  );
  assert.equal(
    organizationRoster("eu").source.retrievedAt,
    "2026-07-12T00:00:00.000Z",
  );
});

test("a country's memberships come from the same rosters, past ones included", () => {
  const of = (iso3: string) =>
    new Map(
      countryMemberships(iso3).map((m) => [m.organizationSlug, m.member.status]),
    );
  assert.equal(of("DZA").get("united-nations"), "current");
  assert.equal(of("tls").get("asean"), "current");
  assert.equal(of("NIC").get("oas"), "withdrawn");
  assert.equal(of("MLI").get("ecowas"), "withdrawn");
  assert.equal(of("DZA").has("who"), false);
  assert.deepEqual(countryMemberships(null), []);
  // A former member shares nothing through the organization it left.
  const shared = (from: string, to: string) =>
    coMembers(from).find((m) => m.countryId === to)?.sharedCount;
  assert.equal(shared("nic", "cri"), 1); // the UN only
  assert.equal(shared("hnd", "cri"), 2); // the UN and the OAS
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

test("absence means non-membership only under a complete roster", () => {
  assert.equal(absenceFromRoster("united-nations", "VAT"), "not_a_member");
  assert.equal(absenceFromRoster("european-union", "CHE"), "not_a_member");
  // Selected rosters: the WHO, NATO and OECD lists here are partial.
  assert.equal(absenceFromRoster("who", "DZA"), "not_recorded");
  assert.equal(absenceFromRoster("nato", "ISL"), "not_recorded");
  assert.equal(absenceFromRoster("european-union", null), "not_recorded");
  assert.equal(absenceFromRoster("unknown-body", "FRA"), "not_recorded");
});

test("a roster names the release behind it, and the UN list claims none", () => {
  assert.deepEqual(organizationRoster("ecowas").source.release, {
    sourceId: "civica_organization_roster_v1",
    version: "organization-membership-release/2026-07-v1",
  });
  assert.equal(
    organizationRoster("asean").source.release?.version,
    "organization-membership-release/2026-07-v1, corrected 2026-12-25",
  );
  // That release holds 23 of the 193 names; the rest come from the UN's page.
  assert.equal(organizationRoster("un").source.release, null);
  assert.equal(
    organizationRoster("un").source.vintage,
    "publisher list checked 2026-07-10",
  );
});
