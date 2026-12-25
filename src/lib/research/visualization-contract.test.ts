import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import ts from "typescript";

import {
  NON_RESEARCH_VISUAL_SURFACES,
  RESEARCH_VISUALIZATION_CONTRACT,
  visualizationContractErrors,
} from "./visualization-contract";

const projectRoot = process.cwd();

test("research visualization inventory is complete and internally coherent", () => {
  assert.deepEqual(visualizationContractErrors(), []);
  assert.equal(RESEARCH_VISUALIZATION_CONTRACT.length, 11);

  for (const entry of RESEARCH_VISUALIZATION_CONTRACT) {
    for (const component of entry.components) {
      assert.equal(
        existsSync(resolve(projectRoot, component)),
        true,
        `${entry.id} references a missing component witness: ${component}`,
      );
    }
  }
});

test("every visual source component is deliberately classified", () => {
  const included = RESEARCH_VISUALIZATION_CONTRACT.flatMap(
    (entry) => entry.components,
  );
  const excluded = NON_RESEARCH_VISUAL_SURFACES.flatMap(
    (entry) => entry.components,
  );
  const all = [...included, ...excluded];

  assert.equal(new Set(all).size, all.length, "visual components overlap");
  for (const component of all) {
    assert.equal(
      existsSync(resolve(projectRoot, component)),
      true,
      `classification references a missing component: ${component}`,
    );
  }
});

test("in-scope component witnesses retain the primitives their contracts rely on", () => {
  const expectedSourceFragments: Record<string, readonly string[]> = {
    "atlas-source-native-map": [
      "SourceNotes",
      "/downloads/civica-atlas-2026-07-11.json.gz",
      "table={{",
    ],
    "organization-membership-map": [
      "MembershipMap",
      "SourceDot",
      "/licensing#rights-manifest",
    ],
    // The three figures of the kit are held by the next test, on the figure itself.
    "index-methodology-weights": ["dimension-weights-table"],
    "indicator-history": ["IndicatorPanels", "SourceMark"],
    // The kit's figure carries the source, the gaps, and the table itself.
    "compare-indicator-history": [
      "IndicatorPanels",
      "SourceDot",
      "Publisher vintage",
      "Download CSV",
      "Not offered: the publisher",
    ],
    "legislature-composition": [
      "ChamberSource",
      "<SeatChart",
      "/licensing#rights-manifest",
    ],
    "party-ideology": [
      "PartyScatter",
      "SourceDot",
      "/licensing#rights-manifest",
    ],
    "leader-tenure": ["TenureTimeline", "SourceLine", "No start date on record"],
    "index-history": [
      "HistoryChart",
      "ScorePosition",
      "ResearchVisualizationDisclosure",
    ],
  };

  for (const entry of RESEARCH_VISUALIZATION_CONTRACT) {
    const body = entry.components
      .map((component) => readFileSync(resolve(projectRoot, component), "utf8"))
      .join("\n");
    for (const fragment of expectedSourceFragments[entry.id] ?? []) {
      assert.match(body, new RegExp(fragment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }
  }
});

/** What a figure of the kit is given, prop by prop, wherever it stands in the file. */
function figureProps(file: string, figure: string): Map<string, string> {
  const source = ts.createSourceFile(file, readFileSync(resolve(projectRoot, file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: ts.JsxAttributes[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText() === figure) found.push(node.attributes);
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.equal(found.length, 1, `${file} should draw one <${figure}>, found ${found.length}`);
  return new Map(
    found[0].properties.flatMap((property) =>
      ts.isJsxAttribute(property) ? [[property.name.getText(), (property.initializer?.getText() ?? "").replace(/\s+/g, " ")] as const] : [],
    ),
  );
}

test("a figure of the kit carries its own source, its own limits and its way to the data", () => {
  const figures: [id: string, figure: string, props: Record<string, readonly RegExp[]>][] = [
    ["index-methodology-weights", "WeightsBar", { source: [/source-input record/, /href="#dimension-weights-table"/], notes: [/not silently assigned a zero weight/] }],
    ["pca-eigenvalue", "ScreeChart", { source: [/href="#[a-z-]+"/, /Download PCA figure CSV/], notes: [/omitted when archived component rows are unavailable/] }],
    ["pulse-backtest-trajectories", "CaseTrajectories", { source: [/Archived Pulse backtest case, run/, /href="\/licensing#rights-manifest"/], notes: [/no retained samples is not drawn and is not interpreted as a zero effect/] }],
  ];
  for (const [id, figure, props] of figures) {
    const { components: [file] } = RESEARCH_VISUALIZATION_CONTRACT.find((entry) => entry.id === id)!;
    const given = figureProps(file, figure);
    for (const [prop, expected] of Object.entries(props)) {
      for (const pattern of expected) assert.match(given.get(prop) ?? "", pattern, `${id}: ${prop} of <${figure}>`);
    }
  }
});

test("data-access links reach a table or an endpoint that still answers", () => {
  for (const entry of RESEARCH_VISUALIZATION_CONTRACT) {
    // The Index history panel is not mounted on any route.
    if (entry.id === "index-history") continue;
    // Every /api/v1/index endpoint answers 410 Gone since the Index retired.
    assert.doesNotMatch(entry.dataAccessPath, /^\/api\/v1\/index/, entry.id);
    const body = entry.components
      .map((component) => readFileSync(resolve(projectRoot, component), "utf8"))
      .join("\n");
    assert.doesNotMatch(body, /href: "\/api\/v1\/index/, entry.id);
    if (entry.dataAccess === "on-page-table") {
      assert.ok(
        body.includes(`id="${entry.dataAccessPath.slice(1)}"`),
        `${entry.id}: ${entry.dataAccessPath} is not on the page`,
      );
    }
  }
});

test("the PCA figure's source link points at a section that exists", () => {
  const appendix = readFileSync(
    resolve(
      projectRoot,
      "src/app/(reader)/civica-index/methodology/pca-appendix/page.tsx",
    ),
    "utf8",
  );
  const chart = appendix.slice(appendix.indexOf("<ScreeChart"));
  const anchor = /href="#([a-z-]+)"/.exec(chart)?.[1];
  assert.ok(anchor);
  const prose = readFileSync(
    resolve(projectRoot, "content/methodology-pca-appendix.md"),
    "utf8",
  );
  assert.ok(
    appendix.includes(`id="${anchor}"`) || prose.includes(`{#${anchor}}`),
    `#${anchor} does not exist`,
  );
});
