import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CompareInternational } from "@/components/compare/CompareInternational";
import { mergeInternationalMemberships } from "@/lib/db/queries-organizations";
import { getOrganizationBySlug } from "@/lib/data/international-organizations";
import { organizationRoster } from "@/lib/organizations/roster";
import { membershipSummary, OrganizationDirectory } from "./OrganizationDirectory";
import { OrgDetailPanel } from "./OrgDetailPanel";
import { membershipNote } from "./org-members";
import { organizationLines, rosterMembers } from "./organizations";

const REGIONS = [
  { id: "fra", region: "Europe" }, { id: "deu", region: "Europe" }, { id: "usa", region: "Americas" }, { id: "bfa", region: "Africa" }, { id: "nga", region: "Africa" },
];
const router = {} as NonNullable<ComponentProps<typeof AppRouterContext>["value"]>;
const html = (slug: string) => {
  const organization = getOrganizationBySlug(slug)!;
  const roster = organizationRoster(organization.id);
  return renderToStaticMarkup(
    createElement(AppRouterContext.Provider, { value: router }, createElement(OrgDetailPanel, { organization, roster, members: rosterMembers(roster, REGIONS) })),
  );
};
const words = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("a partial roster says so, calls nobody a non-member, and calculates no share", () => {
  const text = words(html("nato"));
  assert.match(text, /7 of 32 members are on record here A country that is not listed may still be a member/);
  assert.match(text, /A hatched country may be a member too/);
  assert.match(text, /Not recorded/);
  assert.doesNotMatch(text, /Not a member/);
  assert.doesNotMatch(text.slice(text.indexOf("7 of 32")), /\d%/);
});

test("a complete roster maps non-members, dates its claim, and shows regional shares", () => {
  const text = words(html("un"));
  assert.match(text, /The list names every member on July 10, 2026/);
  assert.match(text, /Not a member/);
  assert.match(text, /193 .*?\d+%/);
  assert.doesNotMatch(text, /Not recorded|every current member/i);
});

test("observers are not called members", () => {
  const text = words(html("oif"));
  assert.match(text, /7 of 88 members and observers are on record/);
  assert.match(text, /Member or observer on record/);
  assert.doesNotMatch(text, /of 88 members are/);
});

test("a partial list leads with its names, and the map is folded under them", () => {
  const partial = html("nato");
  assert.ok(partial.indexOf("name-groups") < partial.indexOf("The same list on a map"));
  assert.ok(partial.indexOf("The same list on a map") < partial.indexOf("chart-figure"));
  const complete = html("un");
  assert.ok(complete.indexOf("chart-figure") < complete.indexOf("name-groups"));
});

test("one country's memberships are summed up with what is not known, never as a bare count", () => {
  const lines = organizationLines();
  const count = (iso3: string, summary = membershipSummary("It", iso3, lines)) => [...summary.matchAll(/\d+/g)].map(([number]) => Number(number));
  assert.match(membershipSummary("Switzerland", "CHE", lines), /^Switzerland: on record as a member of \d+ of these 23 organizations, not a member of \d+, not recorded for \d+\.$/);
  // Taiwan is in the WTO, whose list here is partial.
  assert.match(membershipSummary("Taiwan", "TWN", lines), /not recorded for 1\d\./);
  const [member, all, no, unknown] = count("CHE");
  assert.equal(member + no + unknown, all);
  assert.match(membershipSummary("Mali", "MLI", lines), /former member of 1/);
  assert.match(membershipSummary("Mexico", "MEX", lines), /observer in 1/);
  assert.equal(membershipSummary("Greenland", null, lines), "These lists are kept by state, so they do not say what Greenland belongs to.");
});

test("a withdrawn member keeps its years and is neither mapped nor counted", () => {
  const markup = html("ecowas");
  const text = words(markup);
  assert.match(text, /Members 12 /);
  assert.match(text, /Former 3 withdrawn Burkina Faso Withdrawn, 1975–2025/);
  const table = text.slice(text.indexOf("Show this chart as a table"));
  assert.match(table, /Burkina Faso Not a member/);
  assert.match(table, /Nigeria Member\. Founding member, since 1975/);
});

test("a membership note says only what the record has", () => {
  assert.equal(membershipNote({ joinYear: null, role: null, status: "current", endYear: null }), "");
  assert.equal(membershipNote({ joinYear: 1995, role: null, status: "current", endYear: null }), "Since 1995");
  assert.equal(membershipNote({ joinYear: null, role: null, status: "withdrawn", endYear: 2023 }), "Withdrawn, Start not on record–2023");
});

test("nobody on a roster is dropped when a region is missing", () => {
  const roster = organizationRoster("un");
  const members = rosterMembers(roster, []);
  assert.equal(members.length, roster.members.length);
  const markup = renderToStaticMarkup(
    createElement(AppRouterContext.Provider, { value: router }, createElement(OrgDetailPanel, { organization: getOrganizationBySlug("un")!, roster, members })),
  );
  assert.match(words(markup), /All 193 members are on record here/);
});

test("the list of organizations says which rosters are complete", () => {
  const markup = renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: router }, createElement(OrganizationDirectory, { lines: organizationLines() })));
  assert.match(words(markup), /IMF International Monetary Fund 191 Economy and trade 1944 23 of 191/);
  assert.match(words(markup), /Francophonie 88 members and observers Language/);
  assert.match(words(markup), /ECOWAS Economic Community of West African States 12 Regional organizations 1975 Every member/);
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
    createElement(CompareInternational, {
      countries,
      memberships: mergeInternationalMemberships(countries, memberships),
    }),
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

test("Compare keeps a stored disputed flag visible even when a checked roster overlays the organization", () => {
  const disputedOas = { ...stored("oas", "nicaragua"), disputed: true };
  const cells = compareCells(
    [country("nicaragua", "NIC"), country("mexico", "MEX")],
    [disputedOas],
  );
  assert.deepEqual(cells.get("oas"), [
    "Withdrawn · 1948–2023 · disputed · Source",
    "Member · 1948 · Source",
  ]);
});

test("Compare folds away only the organizations where every country is a full member", () => {
  const countries = [country("france", "FRA"), country("algeria", "DZA")];
  const markup = renderToStaticMarkup(createElement(CompareInternational, { countries, memberships: mergeInternationalMemberships(countries, []) }));
  const [open, folded, unsettled] = markup.split("<details");
  assert.match(open, /class="compare-org">EU</);
  assert.match(folded, /class="compare-org">UN</);
  assert.match(folded, /Both are current members/);
  // A list held in part cannot show a difference, so it is not among them.
  assert.doesNotMatch(open, /Not recorded/);
  assert.match(unsettled, /Not enough on record to compare/);
  assert.match(unsettled, /class="compare-org">WHO</);
});
