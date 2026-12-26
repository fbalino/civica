/**
 * Render tests for Conditions attribution (CLM-020, publisher-attribution/v1):
 * a Civica 0 to 100 position always carries the "Civica calculation" marker
 * and its formula, the comparison view shows publisher components only, and
 * the explorer heads the position column as a Civica calculation.
 */
import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement, type ReactElement } from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { renderToStaticMarkup as renderAlone } from "react-dom/server";

import { CompareConditions } from "@/components/compare/CompareConditions";
import {
  buildConditionsPublicRelease,
  type ConditionsPublicComponent,
  type ConditionsStoredCalculation,
} from "@/lib/conditions/public-release";

import { conditionsFigure } from "@/lib/conditions/unit-labels";

import { CivicaConditionsPanel } from "./CivicaConditionsPanel";
import { ConditionsReleaseExplorer } from "./ConditionsReleaseExplorer";

/** The country search over a table asks for the router. */
const renderToStaticMarkup = (element: ReactElement) => renderAlone(createElement(AppRouterContext.Provider, { value: {} as never }, element));

const RELEASE_ID = "conditions-fixture-v1";
const JAPAN = "japan-id";

function component(
  input: Partial<ConditionsPublicComponent> & Pick<ConditionsPublicComponent, "componentId">,
): ConditionsPublicComponent {
  return {
    nativeValue: null,
    nativeUnit: "percent",
    referenceYear: 2023,
    valueStatus: "observed",
    valueStatusReason: null,
    inclusionDecision: "included",
    sourceId: "world_bank",
    sourceName: "World Bank",
    indicatorId: "indicator",
    upstreamRelease: "fixture release",
    licenseUrl: "https://example.test/license",
    transformationId: "fixture-component/v1",
    ...input,
  };
}

function calculation(
  input: Partial<ConditionsStoredCalculation> &
    Pick<ConditionsStoredCalculation, "dimension" | "calculationKey" | "components">,
): ConditionsStoredCalculation {
  return {
    releaseId: RELEASE_ID,
    jurisdictionId: JAPAN,
    countryName: "Japan",
    countrySlug: "japan",
    countryIso3: "JPN",
    alignmentPolicy: "all-components-same-reference-year/v1",
    alignmentStatus: "aligned",
    referenceYear: 2023,
    normalizedScore: null,
    rawValue: null,
    scoreTransformationId: null,
    scoreSourceId: null,
    scoreSourceName: null,
    scoreIndicatorId: null,
    scoreUpstreamRelease: null,
    scoreLicenseUrl: null,
    ...input,
  };
}

const release = buildConditionsPublicRelease({
  release: {
    releaseId: RELEASE_ID,
    methodologyVersion: "conditions-components/v1",
    manifestSha256: "a".repeat(64),
    createdAt: "2026-07-29T17:05:02.240Z",
  },
  calculations: [
    calculation({
      dimension: "human_development",
      calculationKey: "conditions-calculation/v1/sha256:hdi",
      normalizedScore: 92,
      rawValue: 0.92,
      scoreTransformationId: "conditions-hdi-fixed-bound/v2",
      scoreSourceId: "undp_hdi",
      scoreSourceName: "UNDP",
      scoreIndicatorId: "hdi",
      components: [
        component({
          componentId: "hdi",
          nativeValue: 0.92,
          nativeUnit: "index_0_1",
          sourceId: "undp_hdi",
          sourceName: "UNDP",
          indicatorId: "hdi",
        }),
      ],
    }),
    calculation({
      dimension: "peace_security",
      calculationKey: "conditions-calculation/v1/sha256:gpi",
      normalizedScore: 91.6,
      rawValue: 1.336,
      scoreTransformationId: "conditions-gpi-fixed-bound/v2",
      scoreSourceId: "global_peace_index",
      scoreSourceName: "Institute for Economics & Peace",
      scoreIndicatorId: "GPI_SCORE",
      components: [
        component({
          componentId: "global_peace_index",
          nativeValue: 1.336,
          nativeUnit: "index_1_5_inverted",
          sourceId: "global_peace_index",
          sourceName: "Institute for Economics & Peace",
          indicatorId: "GPI_SCORE",
        }),
      ],
    }),
    calculation({
      dimension: "economic_stability",
      calculationKey: "conditions-calculation/v1/sha256:economic",
      components: [
        component({ componentId: "inflation", nativeValue: 3.3 }),
        component({ componentId: "unemployment", nativeValue: 2.6 }),
        component({ componentId: "gdp_growth", nativeValue: 1.9 }),
      ],
    }),
  ],
});

function unescape(markup: string): string {
  return markup.replaceAll("&#x27;", "'").replaceAll("&amp;", "&").replaceAll("&quot;", '"');
}

function renderPanel(showCivicaPosition?: boolean): string {
  return unescape(
    renderToStaticMarkup(
      createElement(CivicaConditionsPanel, {
        jurisdictionId: JAPAN,
        release,
        ...(showCivicaPosition === undefined ? {} : { showCivicaPosition }),
      }),
    ),
  );
}

test("country Conditions positions carry the Civica-calculation marker and formula", () => {
  const markup = renderPanel();
  assert.match(markup, /92 \/ 100/);
  assert.match(markup, /91\.6 \/ 100/);
  assert.equal(markup.match(/>Civica calculation</g)?.length, 2);
  assert.match(markup, /Civica multiplied UNDP's Human Development Index value \(0 to 1\) by 100\./);
  assert.match(markup, /\(5 − score\) ÷ 4 × 100/);
  assert.match(markup, /aria-label="How Civica calculated this number"/);
  assert.match(markup, /Civica does not combine them/);
  assert.match(markup, />0\.920<\/span> on a 0 to 1 scale/);
});

test("a figure the release only filed under a year is never given that year as its own", () => {
  const copied = { ...release, calculations: release.calculations.map((each) => ({ ...each, components: each.components.map((own) => ({ ...own, upstreamRelease: own.componentId === "hdi" ? "undp_hdi release represented by 2023-Q4" : own.upstreamRelease })) })) };
  const markup = unescape(renderToStaticMarkup(createElement(CivicaConditionsPanel, { jurisdictionId: JAPAN, release: copied }))).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.match(markup, /on a 0 to 1 scale filed under 2023 · UNDP/);
  assert.match(markup, /The release files this under 2023 and does not name the edition · UNDP/);
  // Only that figure. The others keep the year their publisher gives.
  assert.equal(markup.match(/Reference year 2023/g)?.length, 2);
});

test("the comparison panel shows publisher components and no Civica position", () => {
  const markup = renderPanel(false);
  assert.equal(markup.includes("/ 100"), false);
  assert.equal(markup.includes("Civica calculation"), false);
  assert.match(markup, />0\.920<\/span> on a 0 to 1 scale/);
  assert.match(markup, />1\.336<\/span> on a 1 to 5 scale, lower is more peaceful/);
  assert.match(markup, /Civica does not combine them/);
});

test("the compare view keeps its banner true: components only, never normalized", () => {
  const markup = unescape(
    renderToStaticMarkup(
      createElement(CompareConditions, {
        countries: [
          { id: JAPAN, slug: "japan", name: "Japan", iso2: "JP", iso3: "JPN", color: "var(--series-1)" },
        ],
        release,
      }),
    ),
  );
  assert.match(markup, /Reference years can differ across countries or conditions; Civica does\s+not normalize, rank, or combine them here\./);
  assert.equal(markup.includes("/ 100"), false);
  assert.equal(markup.includes("Civica calculation"), false);
  // The publisher's figure, its year, its unit, and who published it.
  assert.match(markup, />0\.920<.*>2023</);
  assert.match(markup, /on a 0 to 1 scale\. <a href="https:\/\/example\.test\/license">UNDP</);
  assert.match(markup, />1\.336</);
});

test("the explorer heads the position column as a Civica calculation and lists the formulas", () => {
  const markup = unescape(
    renderToStaticMarkup(createElement(ConditionsReleaseExplorer, { release })),
  );
  // Every 0 to 100 figure stands in a column that is headed as Civica's own.
  const table = markup.slice(markup.lastIndexOf("<table", markup.indexOf("92 / 100")), markup.indexOf("</table>", markup.indexOf("92 / 100")));
  const headings = [...table.matchAll(/<th[^>]*scope="col"[^>]*>(.*?)<\/th>/g)].map(([, cell]) => cell.replace(/<[^>]+>/g, " ").trim());
  const cells = [...table.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(([, cell]) => cell);
  assert.equal(cells.filter((cell) => cell.includes("/ 100")).length, 2);
  cells.forEach((cell, column) => {
    assert.equal(cell.includes("/ 100"), /^Civica calculation\s+0 to 100, from /.test(headings[column + 1]), headings[column + 1]);
  });
  assert.equal(markup.includes("Published position"), false);
  assert.equal(markup.includes("Score source"), false);
  assert.match(markup, /Civica works out the 0 to 100 figures under “Civica calculation” from\s+each publisher’s own value/);
  assert.match(markup, /<li>Civica multiplied UNDP's Human Development Index value/);
  assert.match(markup, /<li>Civica converted the Global Peace Index score/);
});

test("publisher figures lead each card and no stored unit code is printed", () => {
  const panel = renderPanel();
  const explorer = unescape(
    renderToStaticMarkup(createElement(ConditionsReleaseExplorer, { release })),
  );
  assert.ok(panel.indexOf(">0.920</span>") < panel.indexOf("92 / 100"));
  for (const markup of [panel, explorer]) {
    assert.doesNotMatch(markup, /index_|percent_|\bpercent\b/);
  }
  // The unit stands in the heading, read from the stored figure.
  assert.match(explorer, />on a 1 to 5 scale, lower is more peaceful(, 2023)?</);
  assert.match(explorer, />1\.336</);
});

test("the explorer names a measure's gaps once and never repeats a missing composite", () => {
  const markup = unescape(
    renderToStaticMarkup(createElement(ConditionsReleaseExplorer, { release, continents: { japan: "Asia" } })),
  );
  assert.equal(markup.match(/No composite published/g)?.length, 1);
  assert.doesNotMatch(markup, /Component ledger only/);
  // Three figures of one year say it once, in the year's own column.
  assert.match(markup, /3\.3%[\s\S]*2\.6%[\s\S]*>2023</);
});

test("every unit the Conditions pipeline stores has a reader label", () => {
  const stored = ["src/lib/conditions/production-workflow.ts", "src/lib/conditions/economic.ts"]
    .flatMap((path) => [
      ...readFileSync(path, "utf8").matchAll(/"((?:index|percent)_[a-z0-9_]+)"/g),
    ])
    .map((match) => match[1]);
  assert.ok(stored.length >= 4);
  for (const unit of stored) {
    const { figure, qualifier } = conditionsFigure(1.5, unit);
    assert.notEqual(qualifier, unit.replaceAll("_", " "), `${unit} has no label`);
    assert.match(figure, /^1\.5(00|%)$/);
  }
  assert.deepEqual(conditionsFigure(-0.5, "percent_annual_change"), {
    figure: "-0.5%",
    qualifier: "a year",
  });
});
