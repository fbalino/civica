import assert from "node:assert/strict";
import test from "node:test";

import directory from "@/lib/jurisdictions/directory.generated.json";
import { getInternationalProfile } from "./international-profile";
import { coMembers } from "./roster";

test("co-members name every leading country with its real page slug", () => {
  const profile = getInternationalProfile("austria")!;
  assert.equal(profile.countryId, "aut");
  assert.deepEqual(
    profile.coMembers.map(({ id, sharedCount }) => ({
      countryId: id,
      sharedCount,
    })),
    coMembers("aut").slice(0, 12),
  );
  const slugs = new Set(directory.rows.map((row) => row.slug));
  for (const member of profile.coMembers) {
    assert.ok(slugs.has(member.slug), `${member.slug} is a country page`);
  }
});

test("a country is found by slug or 3-letter code, and an unknown one is null", () => {
  assert.deepEqual(
    getInternationalProfile("AUT"),
    getInternationalProfile("austria"),
  );
  assert.equal(getInternationalProfile("atlantis"), null);
});

test("the checked rosters win: UN members and later corrections are included", () => {
  const orgSlugs = (slug: string) =>
    getInternationalProfile(slug)!.memberships.map((row) => row.orgSlug);
  assert.ok(orgSlugs("timor-leste").includes("asean"));
  const [un] = getInternationalProfile("malta")!.memberships.filter(
    (row) => row.orgId === "un",
  );
  assert.equal(un.status, "current");
  assert.equal(un.provenance.sourceId, null);
});

test("every membership keeps its status and exact provenance", () => {
  const { memberships } = getInternationalProfile("niger")!;
  const ecowas = memberships.find((row) => row.orgSlug === "ecowas")!;
  assert.equal(ecowas.status, "withdrawn");
  assert.equal(ecowas.endYear, 2025);
  for (const { provenance } of memberships) {
    assert.ok(provenance.sourceUrl);
    assert.ok(provenance.upstreamVintage);
    assert.ok(provenance.retrievedAt);
    assert.ok(provenance.coverage);
  }
});
