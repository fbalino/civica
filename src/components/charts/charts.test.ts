import "./ignore-css";

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { SourceDot } from "@/components/SourceDot";
import { ValueOriginNote } from "@/components/provenance/ValueOriginNote";
import { linearScale, timeScale } from "@/lib/charts";
import { ChartFigure, ChartKey, Legend, Plot, PlotAnchor, PlotBar, PlotDot, PlotLabel, PlotLine, RowPlot } from ".";

const render = (element: ReactElement) => renderToStaticMarkup(element);
const x = linearScale({ domain: [0, 10] });
const figure = {
  title: "Two of three countries score above five",
  description: "Score from 0 to 10.",
  source: "Source: the publisher.",
  table: {
    columns: [{ label: "Country" }, { label: "Score", numeric: true }],
    rows: [{ id: "a", cells: ["Aland", 7] }, { id: "b", cells: ["Borduria", 0] }],
  },
};
const row = (id: string, value: number) => ({ id, label: id, value, marks: h(PlotDot, { x: x(value) }) });

test("a figure states its finding, explanation and source, and carries its data as a table", () => {
  const html = render(h(ChartFigure, { ...figure, about: h("p", null, "Scale explanation."), children: h(RowPlot, { x: { scale: x }, rows: [row("a", 7)] }) }));
  assert.match(html, /<h3[^>]*>Two of three countries score above five<\/h3>/);
  assert.match(html, /Score from 0 to 10\./);
  assert.match(html, /<div class="chart-figure__foot"><figcaption class="chart-figure__source">Source: the publisher\.<\/figcaption>/);
  assert.match(html, /aria-label="About this chart"/);
  assert.match(html, /Scale explanation\./);
  assert.match(html, /Show <span class="sr-only">this chart <\/span>as a table/);
  assert.match(html, /<th scope="row">Borduria<\/th><td data-numeric="">0<\/td>/);
});

test("the server sends the whole drawing, with no tab stop that needs a script to work", () => {
  const html = render(
    h(ChartFigure, {
      ...figure,
      marks: [{ id: "a", title: "Aland" }],
      children: h(Plot, { height: 100, x: { scale: x }, children: h(PlotDot, { x: x(7), mark: "a" }) }),
    }),
  );
  assert.match(html, /<circle[^>]*cx="70%"[^>]*data-mark="a"/);
  assert.doesNotMatch(html, /tabindex|role="application"/i);
});

test("the drawing never carries text that would scale with it", () => {
  const html = render(
    h(Plot, {
      height: 200,
      x: { scale: timeScale({ domain: [2000, 2020] }), title: "Year" },
      y: { scale: linearScale({ domain: [0, 1], axis: "y" }), title: "Index" },
      rules: [{ axis: "y", at: 50, label: "Average 0.5" }],
      endLabels: [{ key: "a", label: "Aland", y: 20, color: "var(--series-1)" }],
      labels: h(PlotLabel, { x: 10, y: 10, children: "Peak" }),
      children: h(PlotLine, { d: "M0 0L100 20" }),
    }),
  );
  assert.doesNotMatch(html, /<text/);
  for (const words of ["2010", "0.4", "Year", "Index", "Average 0.5", "Aland", "Peak"]) assert.ok(html.includes(`>${words}<`), words);
});

test("an absent series keeps its figure and gives the reason in words", () => {
  const html = render(
    h(ChartFigure, {
      title: "Press freedom",
      description: "Annual score.",
      source: "Source: the publisher.",
      absence: { status: "withheld", reason: "The publisher does not allow republication." },
    }),
  );
  assert.match(html, /Press freedom/);
  assert.match(html, /Withheld/);
  assert.match(html, /The publisher does not allow republication\./);
  assert.doesNotMatch(html, /<table|<svg/);
});

test("the source line holds the site's own provenance marks", () => {
  const source = h("span", null,
    h(SourceDot, { source: "world_bank", retrievedAt: "2026-12-01T00:00:00Z" }),
    h(ValueOriginNote, { origin: { kind: "civica_calculation", transformationId: "conditions-hdi-fixed-bound/v2" } }),
  );
  const html = render(h(ChartFigure, { ...figure, source, children: null }));
  const caption = html.slice(html.indexOf("<figcaption"), html.indexOf("</figcaption>"));
  assert.match(caption, /Source: World Bank/);
  assert.match(caption, /Civica calculation/);
});

test("a row chart reads as text: names, values and a publisher's own ends", () => {
  const html = render(h(RowPlot, { rows: [{ ...row("Rule of Law", 7), ends: { start: "0, weaker", end: "10, stronger" } }], valueTitle: "Score" }));
  for (const words of ["Rule of Law", "7", "0, weaker", "10, stronger", "Score"]) assert.ok(html.includes(`>${words}<`), words);
});

test("an empty path and a zero-length bar draw nothing", () => {
  assert.equal(render(h("svg", null, h(PlotLine, { d: "" }), h(PlotBar, { x0: 0, x1: 0 }))), "<svg></svg>");
});

test("a bar covers the stretch between its edges in either order, and remembers where it grows from", () => {
  const bar = (x0: number, x1: number) => render(h("svg", null, h(PlotBar, { x0, x1 })));
  assert.match(bar(20, 60), /x="20%" width="40%" y="0%" height="100%"/);
  assert.doesNotMatch(bar(20, 60), /data-from/);
  assert.match(bar(60, 20), /x="20%" width="40%"[^>]*data-from="end"/);
});

test("tick labels stand at their values, and a gridline goes where its label goes", () => {
  const scale = linearScale({ domain: [0, 1000], ticks: 10 });
  const html = render(h(RowPlot, { x: { scale }, rows: [row("a", 7)] }));
  const labels = [...html.matchAll(/<span class="chart-tick"[^>]*?(?:data-layouts="([^"]*)" )?style="left:([\d.]+)%">([\d,]+)</g)].map(([, layouts, at, label]) => ({ layouts, at: Number(at), label }));
  assert.ok(labels.length > 3);
  for (const { at, label } of labels) assert.equal(at, Number(label.replace(",", "")) / 10);
  const lines = [...html.matchAll(/<line x1="([\d.]+)%" x2="[\d.]+%" y1="0" y2="100%"(?: data-layouts="([^"]*)")?/g)].map(([, at, layouts]) => ({ at: Number(at), layouts }));
  assert.deepEqual(lines, labels.map(({ at, layouts }) => ({ at, layouts })));
});

test("a shaded stretch and the names at line ends stand where they are asked to", () => {
  const html = render(
    h(Plot, {
      height: 200,
      spans: [{ kind: "period", from: 20, to: 45, label: "Period" }],
      endLabels: [{ key: "a", label: "Aland", y: 25, color: "red" }, { key: "b", label: "Borduria", y: 27, color: "red" }],
      children: null,
    }),
  );
  assert.match(html, /data-kind="period" style="left:20%;width:25%"/);
  // 25 and 27 of 200 pixels are 4 apart; two lines of 16 need 16, shared evenly around 52.
  assert.deepEqual([...html.matchAll(/class="chart-end-label" style="--chart-y:([\d.]+)%/g)].map(([, y]) => Number(y)), [22, 30]);
});

test("a rule stands at its value and is named under the rows", () => {
  const html = render(h(RowPlot, { x: { scale: x }, rows: [row("a", 7)], rule: { at: x(4), label: "Threshold, 4" } }));
  assert.match(html, /<g class="chart-rule"><line x1="40%" x2="40%"/);
  assert.match(html.slice(html.indexOf("</ul>")), /style="left:40%">Threshold, 4</);
});

test("an anchor is a full-height stop at its value", () => {
  assert.match(render(h("svg", null, h(PlotAnchor, { x: 25, mark: "2001" }))), /x1="25%" x2="25%" y1="0" y2="100%" data-mark="2001"/);
});

test("the legend names every color in words", () => {
  const html = render(h(Legend, { items: [{ label: "Broad Front", color: "var(--party-1)", value: 48 }, { label: "No data", shape: "hatch" }] }));
  assert.match(html, /Broad Front/);
  assert.match(html, />48</);
  assert.match(html, /No data/);
});

test("ChartKey is the one place that draws a key, and gives a pale color its edge", () => {
  const drawn = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx"))
    .filter((file) => /className=["'{`][^>]*\bchart-key\b/.test(readFileSync(`src/${file}`, "utf8")));
  assert.deepEqual(drawn, ["components/charts/Legend.tsx"]);
  assert.match(render(h(ChartKey, { shape: "line", color: "var(--series-2)" })), /data-edge=""/);
  assert.doesNotMatch(render(h(ChartKey, { shape: "line", color: "var(--series-1)" })), /data-edge/);
});

test("no drawing works out a position with calc() in an attribute, which only Chromium reads", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".tsx"));
  const wrong = files.filter((file) => /\s(?:x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|d|transform)=(?:\{?["'`])calc\(/.test(readFileSync(`src/${file}`, "utf8")));
  assert.deepEqual(wrong, []);
});
