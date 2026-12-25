import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";

import { rosterMembers } from "@/components/atlas/organizations";
import { organizationRoster } from "@/lib/organizations/roster";
import { MAP_COUNTRIES } from "./map-countries";
import { CORRECTED_NAMES } from "./reader-names";

test("a corrected name stands on every map and in every roster", () => {
  const dominican = CORRECTED_NAMES["the-dominican"];
  assert.equal(MAP_COUNTRIES.find(({ iso3 }) => iso3 === "DOM")?.name, dominican);
  assert.equal(rosterMembers(organizationRoster("un"), []).find(({ id }) => id === "dom")?.name, dominican);
});
