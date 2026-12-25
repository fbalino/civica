import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CompareInternational } from "@/components/compare/CompareInternational";
import type { OrgDetail } from "./organizations";

// The panel imports its stylesheet; Node has no loader for it.
registerHooks({
  load: (url, context, nextLoad) =>
    url.endsWith(".css")
      ? { format: "module", source: "", shortCircuit: true }
      : nextLoad(url, context),
});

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
      coverage,
      release: coverage === "complete" ? null : { sourceId: "civica_organization_roster_v1", version: "release/v1" },
    },
  };
}

async function render(value: OrgDetail): Promise<string> {
  const { OrgDetailPanel } = await import("./OrgDetailPanel");
  return renderToStaticMarkup(
    createElement(OrgDetailPanel, { detail: value, countries: [] }),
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

test("Compare separates non-membership from an unrecorded membership", () => {
  const country = (id: string, iso3: string) => ({
    jurisdiction: { id, slug: id, name: id, iso2: null, iso3 },
    seriesColor: "var(--series-a)",
  });
  const membership = (orgSlug: string, jurisdictionId: string) => ({
    jurisdictionId,
    orgId: orgSlug,
    orgSlug,
    orgName: orgSlug,
    orgFullName: null,
    orgType: "regional",
    foundedYear: null,
    joinDate: null,
    endDate: null,
    role: null,
    status: "current",
    disputed: false,
    sourceUrl: null,
    upstreamVintage: null,
  });
  const markup = renderToStaticMarkup(
    createElement(CompareInternational, {
      countries: [country("france", "FRA"), country("algeria", "DZA")],
      memberships: [
        membership("european-union", "france"),
        membership("who", "france"),
        membership("united-nations", "france"),
      ],
    }),
  );
  const cellsAfter = (org: string) =>
    markup.slice(markup.indexOf(`compare-intl-org-primary">${org}<`));
  assert.match(cellsAfter("european-union"), /^.*?Not a member/);
  assert.match(cellsAfter("who"), /^.*?Not recorded/);
  // Algeria's UN membership comes from the complete UN list.
  assert.match(cellsAfter("united-nations").slice(0, 900), /Shared/);
  assert.doesNotMatch(markup, />—</);
});
