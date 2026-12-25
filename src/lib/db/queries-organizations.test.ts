import assert from "node:assert/strict";
import test from "node:test";

import { withCheckedRoster, type OrgMembershipDetail } from "./queries-organizations";

const storedOas: OrgMembershipDetail = {
  orgId: "3f0c7c1e-0000-4000-8000-000000000001",
  orgSlug: "oas",
  orgName: "OAS",
  orgFullName: "Organization of American States",
  orgType: "regional",
  foundedYear: 1948,
  totalMembers: 35,
  hqSlug: "united-states",
  hqName: "United States",
  wikidataQid: null,
  joinDate: "1948-01-01",
  joinDatePrecision: "year",
  endDate: null,
  endDatePrecision: "unknown",
  role: "founding",
  status: "current",
  disputed: false,
  sourceId: "civica_organization_roster_v1",
  sourceUrl: "https://www.oas.org/en/member_states/default.asp",
  sourceLicense: "terms",
  sourceRetrievedAt: "2026-07-12T00:00:00.000Z",
  upstreamVintage: "organization-membership-release/2026-07-v1",
};

test("a country page shows a membership that ended as ended, though storage says current", () => {
  const rows = withCheckedRoster([storedOas], "NIC");
  const oas = rows.find((row) => row.orgSlug === "oas")!;
  assert.equal(oas.status, "withdrawn");
  assert.equal(oas.endDate, "2023-01-01");
  assert.equal(oas.orgId, storedOas.orgId);
  assert.equal(oas.sourceRetrievedAt, "2026-12-25T00:00:00.000Z");
});

test("a country page lists UN and ASEAN membership that storage lacks", () => {
  const rows = withCheckedRoster([], "TLS");
  assert.deepEqual(
    rows.map((row) => [row.orgSlug, row.status, row.joinDate, row.sourceId]),
    [
      ["asean", "current", "2025-01-01", "civica_organization_roster_v1"],
      ["united-nations", "current", null, null],
    ],
  );
});
