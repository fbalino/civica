import "@/lib/qa/testing/ignore-css";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CompareInternational } from "@/components/compare/CompareInternational";
import type { OrgDetail } from "./organizations";

function detail(coverage: "complete" | "selected", memberCount: number): OrgDetail {
  return {
    organization: {
      id: "org",
      slug: "org",
      name: "ORG",
      fullName: "Test Organization",
      type: "trade",
      foundedYear: 1950,
      hqCountry: null,
      memberCount,
      description: null,
      extra: null,
    },
    members: [
      { id: "fra", name: "France", slug: "france", region: "Europe", joinYear: null, role: null, inAtlas: true },
      { id: "jpn", name: "Japan", slug: "japan", region: "Asia", joinYear: null, role: null, inAtlas: true },
    ],
    membershipSource: {
      label: "Members",
      url: "https://example.test/members",
      license: "terms",
      retrievedAt: "2026-07-12T00:00:00.000Z",
      checkedOn: "July 12, 2026",
      coverage,
      release: coverage === "complete" ? null : { sourceId: "civica_organization_roster_v1", version: "release/v1" },
      vintage: "release/v1",
    },
  };
}

async function render(value: OrgDetail): Promise<string> {
  const { OrgDetailPanel } = await import("./OrgDetailPanel");
  return renderToStaticMarkup(
    createElement(OrgDetailPanel, { detail: value, mapCountries: [] }),
  );
}

test("a partial roster says so and calculates no regional share", async () => {
  const markup = await render(detail("selected", 193));
  assert.match(markup, /2 of 193 members recorded here/);
  assert.match(markup, /it may still be a\s+member/);
  assert.match(markup, /Not recorded here/);
  assert.match(markup, /fill:url\(#organization-not-recorded\)/);
  assert.doesNotMatch(markup, /Regional distribution/);
  assert.doesNotMatch(markup, /org-region-card/);
  assert.doesNotMatch(markup, />Not a member</);
});

test("a complete roster maps non-members and shows regional shares", async () => {
  const markup = await render(detail("complete", 2));
  assert.match(markup, /Regional distribution/);
  assert.match(markup, /Not a member/);
  assert.doesNotMatch(markup, /fill:url\(#organization-not-recorded\)/);
  assert.doesNotMatch(markup, /Not recorded here/);
});

test("a complete roster dates its claim instead of calling the list current", async () => {
  const markup = await render(detail("complete", 2));
  assert.match(markup, /2 members as of July 12, 2026/);
  assert.match(markup, /Every member as of July 12, 2026 is listed\./);
  assert.doesNotMatch(markup, /[Ee]very current member/);
});

test("observers are not counted or mapped as members", async () => {
  const value = detail("selected", 88);
  value.members[1].role = "observer";
  const markup = await render(value);
  assert.match(markup, /2 of 88 members and observers recorded here/);
  assert.match(markup, /Member or observer/);
  assert.doesNotMatch(markup, /2 of 88 members recorded/);
});

const country = (id: string, iso3: string) => ({ id, slug: id, name: id, iso2: null, iso3, color: "var(--series-1)" });
const stored = (orgSlug: string, jurisdictionId: string) => ({
  jurisdictionId,
  orgId: orgSlug,
  orgSlug,
  orgName: orgSlug,
  orgFullName: null,
  orgType: "regional",
  foundedYear: null,
  joinDate: "1948-01-01",
  endDate: null,
  role: null,
  status: "current",
  disputed: false,
  sourceUrl: null,
  upstreamVintage: null,
});

/** The Compare table as organization name -> one text per country. */
function compareCells(
  countries: ReturnType<typeof country>[],
  memberships: ReturnType<typeof stored>[] = [],
): Map<string, string[]> {
  const markup = renderToStaticMarkup(
    createElement(CompareInternational, { countries, memberships }),
  );
  const rows = [...markup.matchAll(/<tr data-row[^>]*>(.*?)<\/tr>/g)];
  return new Map(
    rows.map(([, row]) => [
      row.match(/class="compare-org">([^<]*)/)![1],
      [...row.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((cell) => cell[1].replace(/<[^>]+>/g, "")),
    ]),
  );
}

test("Compare separates non-membership from an unrecorded membership", () => {
  const cells = compareCells([country("france", "FRA"), country("algeria", "DZA")]);
  assert.deepEqual(cells.get("EU"), ["Member · 1958 · Source", "Not a member"]);
  assert.deepEqual(cells.get("WHO"), ["Member · Source", "Not recorded"]);
});

test("Compare lists the UN even when no compared country has a stored row", () => {
  const cells = compareCells([country("algeria", "DZA"), country("malta", "MLT")]);
  assert.deepEqual(cells.get("UN"), ["Member · Source", "Member · Source"]);
});

test("Compare shows a joined, a former and an observing country as what they are", () => {
  const asean = compareCells([country("timor", "TLS"), country("indonesia", "IDN")]);
  assert.deepEqual(asean.get("ASEAN"), [
    "Member · 2025 · Source",
    "Member · 1967 · Source",
  ]);
  // The stored row still says "current" until the next release is written.
  const oas = compareCells(
    [country("nicaragua", "NIC"), country("mexico", "MEX")],
    [stored("oas", "nicaragua")],
  );
  assert.deepEqual(oas.get("oas"), [
    "Withdrawn · 1948–2023 · Source",
    "Member · 1948 · Source",
  ]);
  assert.match(oas.get("OIF")![1], /^Observer · 2014/);
});

test("Compare folds away only the organizations where every country is a full member", () => {
  const markup = renderToStaticMarkup(createElement(CompareInternational, { countries: [country("france", "FRA"), country("algeria", "DZA")], memberships: [] }));
  const [open, folded, unsettled] = markup.split("<details");
  assert.match(open, /class="compare-org">EU</);
  assert.match(folded, /class="compare-org">UN</);
  assert.match(folded, /Both are current members/);
  // A list held in part cannot show a difference, so it is not among them.
  assert.doesNotMatch(open, /Not recorded/);
  assert.match(unsettled, /Not enough on record to compare/);
  assert.match(unsettled, /class="compare-org">WHO</);
});
