import "../world/ignore-assets";

import assert from "node:assert/strict";
import { test } from "node:test";

import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CHART_TEXT, estimateTextWidth, LAYOUT_WIDTH, stackLabels, type ValueLabel } from "@/lib/charts";
import {
  AreaCompare,
  BarCell,
  BarList,
  Beeswarm,
  IntervalCurve,
  MeasureRows,
  partyPositions,
  PartyScatter,
  ScreeChart,
  StripDistribution,
  DividedBar,
  WeightsBar,
  type Measure,
  type PartyPosition,
} from ".";
import { timesText } from "./AreaCompare";
import { nameLayers } from "./name-layers";
import { extremeText, summarize } from "./summary";

const LINE = CHART_TEXT.line;
/** The country search asks for the router. */
const render = (element: ReactElement) => renderToStaticMarkup(h(AppRouterContext.Provider, { value: {} as never }, element));
const text = { title: "A finding", description: "What is drawn.", source: "Source: the publisher." };
/** The rows of the table equivalent, as text. */
const tableRows = (html: string) =>
  [...html.slice(html.indexOf("<tbody>")).matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row]) =>
    [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, cell]) => cell.replace(/<[^>]+>/g, "")),
  );
/** The captures of every match, as numbers. */
const numbers = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match.slice(1).map(Number));
const drawing = (html: string) => html.slice(html.indexOf('class="chart-stage'), html.indexOf("<figcaption"));

/* ── Layout ─────────────────────────────────────────────────────────── */

function boxesAt(labels: readonly ValueLabel[], solvedAt: number, width: number) {
  const { labels: placed } = stackLabels(labels, solvedAt);
  return placed.map(({ key, at, label, strong, line, dx, align }) => {
    const size = estimateTextWidth(label) * (strong ? 1.08 : 1);
    const anchor = (at / 100) * width + dx;
    const left = align === "start" ? anchor : align === "end" ? anchor - size : anchor - size / 2;
    return { key, line, left, right: left + size, value: (at / 100) * width };
  });
}

const CROWDED: ValueLabel[] = [
  { key: "chosen", at: 93, label: "Saint Vincent and the Grenadines 88.1", strong: true },
  { key: "low", at: 0, label: "Central African Republic 54.4" },
  { key: "high", at: 100, label: "Monaco 89.8" },
];

test("labels over a strip keep apart, stay inside and all remain, at the solved width and any wider one", () => {
  for (const solvedAt of [LAYOUT_WIDTH.narrow, LAYOUT_WIDTH.wide]) {
    for (const width of [solvedAt, solvedAt + 97, 1152]) {
      const boxes = boxesAt(CROWDED, solvedAt, width);
      assert.deepEqual(boxes.map(({ key }) => key).sort(), ["chosen", "high", "low"]);
      for (const box of boxes) {
        assert.ok(box.left >= -1 && box.right <= width + 1, `${box.key} leaves the plot at ${width}`);
        for (const other of boxes) {
          if (other.key !== box.key && other.line === box.line) {
            assert.ok(other.right <= box.left || box.right <= other.left, `${box.key} covers ${other.key} at ${width}`);
          }
        }
      }
    }
  }
});

test("a pointer from an outer line never runs through a name nearer the marks", () => {
  const boxes = boxesAt(CROWDED, LAYOUT_WIDTH.narrow, LAYOUT_WIDTH.narrow);
  for (const outer of boxes) {
    for (const inner of boxes.filter(({ line }) => line < outer.line)) {
      assert.ok(outer.value <= inner.left || outer.value >= inner.right, `${outer.key} strikes through ${inner.key}`);
    }
  }
});

test("names that fit share one line and sit over their values", () => {
  const { lines, labels } = stackLabels([{ key: "a", at: 20, label: "Aland 2" }, { key: "b", at: 70, label: "Borduria 7" }], LAYOUT_WIDTH.narrow);
  assert.equal(lines, 1);
  assert.deepEqual(labels.map(({ dx }) => dx), [0, 0]);
});

/* ── Distribution ───────────────────────────────────────────────────── */

const item = (key: string, value: number) => ({ key, name: key, value });

test("the summary finds the median and everyone at either end", () => {
  const odd = summarize([item("c", 3), item("a", 1), item("b", 2)]);
  assert.equal(odd?.median, 2);
  const even = summarize([item("a", 1), item("b", 2), item("c", 4), item("d", 4)]);
  assert.equal(even?.median, 3);
  assert.equal(extremeText(even?.highest ?? [], String), "c and 1 more 4");
  assert.equal(summarize([]), null);
  assert.throws(() => summarize([item("a", NaN)]), /count it as missing/);
});

const population = { count: 5, name: "sovereign states" };
const values = [item("Aland", 2), item("Borduria", 8), item("Syldavia", 5)];

test("a swarm names the selected country and both extremes, and says how many have no value", () => {
  const html = render(h(Beeswarm, { ...text, measure: "Score", values, selected: "Syldavia", population }));
  for (const name of ["Syldavia 5", "Aland 2", "Borduria 8"]) assert.ok(drawing(html).includes(name), name);
  assert.match(html, /3 of 5 sovereign states have a value, 2 have none\./);
  assert.deepEqual(tableRows(html), [["Aland", "2"], ["Syldavia", "5"], ["Borduria", "8"]]);
  assert.equal([...html.matchAll(/<circle[^>]*var\(--here\)/g)].length, 1);
  // The axis runs from 2 to 8, so 5 is in the middle, which is also the median.
  const at = Object.fromEntries([...html.matchAll(/<circle[^>]* cx="([\d.]+)%"[^>]*data-mark="(\w+)"/g)].map(([, cx, key]) => [key, Number(cx)]));
  assert.deepEqual(at, { Aland: 0, Borduria: 100, Syldavia: 50 });
  assert.match(html, /<g class="chart-rule"><line x1="50%"/);
  assert.match(html, />Median 5</);
});

test("a swarm of years about nobody in particular prints years and singles out no country", () => {
  const values = [["us", "United States", 1789], ["no", "Norway", 1814], ["sd", "South Sudan", 2011]].map(([key, name, value]) => ({ key: String(key), name: String(name), value: Number(value) }));
  const html = render(h(Beeswarm, { ...text, measure: "Year enacted", format: { year: true }, values, population: { count: 3, name: "constitutions" } }));
  assert.match(html, /United States 1789/);
  assert.match(html, /Median 1814/);
  assert.doesNotMatch(html, /1,\d{3}/);
  assert.doesNotMatch(html, /Other constitutions/);
  assert.doesNotMatch(drawing(html), /--here/);
});

test("more values than there are countries stops the page being built", () => {
  const few = { count: 2, name: "states" };
  assert.throws(() => render(h(Beeswarm, { ...text, measure: "Score", values, selected: "Aland", population: few })), /3 values for 2 states/);
  assert.throws(() => render(h(StripDistribution, { ...text, selected: { key: "Aland", name: "Aland" }, population: few, strips: [{ id: "a", label: "Score", values }] })), /3 values for 2 states/);
});

const strip = (more: object) =>
  drawing(render(h(StripDistribution, { ...text, selected: { key: "Aland", name: "Aland" }, population, strips: [{ id: "a", label: "Score", values: [item("Aland", 60), item("Borduria", 80), item("Syldavia", 90)], ...more }] })));
const ticksOf = (html: string) => Object.fromEntries([...html.matchAll(/<rect x="([\d.]+)%" data-mark="(\w+)"/g)].map(([, x, key]) => [key, Number(x)]));

test("ticks stand at their values: between the extremes, or on the whole of a percentage", () => {
  assert.deepEqual(ticksOf(strip({})), { Aland: 0, Borduria: 66.67, Syldavia: 100 });
  assert.deepEqual(ticksOf(strip({ format: { unit: "%" } })), { Aland: 60, Borduria: 80, Syldavia: 90 });
  assert.match(strip({}), /<circle[^>]* cx="66\.67%"/, "the median");
});

test("one far value stands at the end of the line, is named with its figure, and leaves the others room", () => {
  const prices = [item("Afar", -6.601), item("Borduria", 4.8), item("Cadwal", 40), item("Dorne", 138.84), item("Elbonia", 219.884)];
  const html = render(h(StripDistribution, { ...text, selected: { key: "Borduria", name: "Borduria" }, population, strips: [{ id: "a", label: "Inflation, %", format: { digits: 1, unit: "%" }, drawTo: 40, domain: [-6.601, 219.884], values: prices }] }));
  const at = ticksOf(html);
  assert.deepEqual([at.Afar, at.Cadwal, at.Dorne, at.Elbonia], [0, 100, 100, 100]);
  assert.ok(at.Borduria > 20, "an ordinary figure is not pressed against the start");
  assert.match(html, /Elbonia 219\.9%, and 1 more above 40\.0%/);
  assert.match(html, /Inflation, %\. Past the end of the line, above 40\.0%: Elbonia 219\.9% and Dorne 138\.8%\./);
  assert.match(html, />Afar −6\.6%</);
  assert.match(html, /class="chart-strips__zero"/);
  // The table and the reading keep the figure itself.
  assert.ok(tableRows(html).some(([name, value]) => name === "Elbonia" && value === "219.9%"));
});

test("the country that is itself past the end says so beside its own name", () => {
  const html = drawing(render(h(StripDistribution, { ...text, selected: { key: "Elbonia", name: "Elbonia" }, population, strips: [{ id: "a", label: "Inflation, %", format: { digits: 1, unit: "%" }, drawTo: 40, values: [item("Afar", 1), item("Elbonia", 219.884)] }] })));
  assert.equal(ticksOf(html).Elbonia, 100);
  assert.match(html, /<strong>Elbonia 219\.9%, above 40\.0%<\/strong>/);
});

test("the publisher's range and another year are said with the country's own figure only", () => {
  const html = render(h(StripDistribution, { ...text, selected: { key: "Aland", name: "Aland" }, population, strips: [{ id: "a", label: "Score", format: { digits: 1 }, values: [item("Aland", 5), item("Borduria", 6)], domain: [0, 10], interval: { low: 4, high: 7 }, when: "2022" }] }));
  assert.match(html, /class="chart-strips__range" x="40%" width="30%"/);
  assert.match(html, /<strong>Aland 5\.0 \(4\.0 to 7\.0\) in 2022<\/strong>/);
  assert.match(html, /Publisher’s range/);
  assert.deepEqual(tableRows(html), [["Aland", "5.0 (4.0 to 7.0) in 2022"], ["Borduria", "6.0"]]);
  assert.doesNotMatch(strip({}), /chart-strips__range|chart-strips__zero/);
});

test("a value past the nominal range widens the strip and never leaves it", () => {
  assert.deepEqual(ticksOf(strip({ domain: [0, 80] })), { Aland: 66.67, Borduria: 88.89, Syldavia: 100 });
});

test("countries are read along the strip, from its lowest value to its highest", () => {
  const html = render(h(StripDistribution, { ...text, selected: { key: "Borduria", name: "Borduria" }, population, strips: [{ id: "a", label: "Score", values: [item("Zembla", 1), item("Aland", 3), item("Borduria", 2)] }] }));
  assert.deepEqual(tableRows(html).map(([name]) => name), ["Zembla", "Borduria", "Aland"]);
});

test("a swarm of equal values and one without any still render", () => {
  assert.match(render(h(Beeswarm, { ...text, measure: "Score", values: [item("a", 4), item("b", 4)], selected: "b", population })), /b 4/);
  const none = render(h(Beeswarm, { ...text, measure: "Score", values: [], selected: "a", population }));
  assert.match(none, /None of the 5 sovereign states has a value\./);
  assert.doesNotMatch(none, /<svg/);
});

test("strips keep separate scales, count their states and mark the median as Civica's own", () => {
  const html = render(
    h(StripDistribution, {
      ...text,
      selected: { key: "Aland", name: "Aland" },
      population,
      strips: [
        { id: "a", label: "Score", values },
        { id: "b", label: "Income", values: [item("Borduria", 900), item("Syldavia", 100)] },
      ],
    }),
  );
  assert.match(html, /3 of 5 sovereign states, median 5</);
  assert.match(html, /2 of 5 sovereign states, median 500</);
  assert.match(html, /Median, calculated by Civica/);
  assert.match(html, /Aland has no value for: Income\./);
  assert.equal([...drawing(html).matchAll(/Aland 2/g)].length, 1, "a selected country at one end is named once");
  // Borduria tops both strips, so its ticks end both, on two unrelated scales.
  assert.equal([...html.matchAll(/x="100%" data-mark="Borduria"/g)].length, 2);
  assert.deepEqual(tableRows(html)[0], ["Aland", "2", "No value"]);
});

/* ── Intervals ──────────────────────────────────────────────────────── */

const scale = { low: -2.5, high: 2.5, format: { digits: 2 } };

const estimates = (...rows: Measure["estimates"]): Measure => ({ id: "m", label: "Estimate", publisher: "A bank, 2024", scale, estimates: rows });

test("a measure prints the estimate and interval of each country in the table and never invents either", () => {
  const html = render(
    h(MeasureRows, {
      ...text,
      intervalName: "90% interval",
      measures: [
        estimates(
          { id: "a", label: "Aland", value: 1, interval: { low: 0.5, high: 1.5 } },
          { id: "b", label: "Borduria", value: -1 },
          { id: "c", label: "Syldavia", value: null, absence: "not covered in 2024" },
        ),
      ],
    }),
  );
  assert.deepEqual(tableRows(html).map((row) => row.slice(2, 5)), [
    ["Aland", "1.00", "0.50 to 1.50"],
    ["Borduria", "−1.00", "None held"],
    ["Syldavia", "No value", ""],
  ]);
  // 1 and −1 of −2.5 to 2.5, and an interval from 0.5 to 1.5.
  assert.deepEqual(numbers(drawing(html), /<circle[^>]* cx="([\d.]+)%"/g), [[70], [30]]);
  assert.deepEqual(numbers(drawing(html), /<rect[^>]* x="([\d.]+)%" width="([\d.]+)%"/g), [[60, 20]]);
  assert.match(html, /Syldavia: not covered in 2024\./);
});

test("an interval past the publisher's nominal range widens the scale instead of leaving the plot", () => {
  const html = render(h(MeasureRows, { ...text, intervalName: "90% interval", measures: [estimates({ id: "a", label: "Aland", value: -2.4, interval: { low: -2.8, high: -2 } })] }));
  assert.match(html, /<rect[^>]*x="0%"/);
});

const freedom = {
  id: "freedom",
  label: "Rights",
  publisher: "A house, 2025",
  scale: { low: 2, high: 14, lowMeans: "freer", highMeans: "less free" },
  estimates: [{ id: "a", label: "Aland", value: 2 }],
};
const law = { id: "law", label: "Law", publisher: "A bank, 2024", scale, estimates: [{ id: "a", label: "Aland", value: 0, interval: { low: -1, high: 1 } }] };

test("each measure keeps its publisher's ends and direction, with no shared axis", () => {
  const html = render(h(MeasureRows, { ...text, intervalName: "Interval", measures: [freedom, law] }));
  assert.match(drawing(html), /2, freer/);
  assert.match(drawing(html), /14, less free/);
  assert.match(drawing(html), /no interval held/);
  assert.doesNotMatch(html, /chart-axis"/);
  assert.match(html, /<circle[^>]*cx="0%"/, "the low, freer end stays on the left");
  assert.match(html, /<circle[^>]*cx="50%"/);
});

test("a scale whose low number is the most runs from its high number, in the drawing and in the words", () => {
  const upward = { ...freedom, scale: { ...freedom.scale, fromHigh: true, ticks: [14, 8, 2] }, estimates: [{ id: "a", label: "Aland", value: 2 }, { id: "b", label: "Borduria", value: 14 }] };
  const html = render(h(MeasureRows, { ...text, intervalName: "Interval", measures: [upward, law] }));
  const dots = numbers(drawing(html), /<circle[^>]*cx="([\d.]+)%"/g).flat();
  assert.deepEqual(dots.slice(0, 2), [100, 0], "the freest, at 2, stands furthest right");
  assert.match(html, /From less free to freer/);
  assert.match(drawing(html), /left:0%">14<.*left:50%">8<.*left:100%">2</, "the publisher's own numbers");
  assert.equal(tableRows(html)[0].at(-1), "14, less free, to 2, freer");
  const one = drawing(render(h(MeasureRows, { ...text, intervalName: "Interval", measures: [{ ...upward, estimates: upward.estimates.slice(0, 1) }] })));
  assert.match(one, /<span>14, less free<\/span><span>2, freer<\/span>/);
});

test("a measure with nobody in it says so instead of failing", () => {
  const html = render(h(MeasureRows, { ...text, intervalName: "Interval", measures: [law, { ...freedom, estimates: [] }] }));
  assert.deepEqual(tableRows(html).map((row) => row.slice(0, 3)), [["Law", "A bank, 2024", "0.00"], ["Rights", "A house, 2025", "No value"]]);
  assert.match(html, /Rights: no value on record\./);
  assert.match(render(h(MeasureRows, { ...text, intervalName: "Interval", measures: [{ ...freedom, estimates: [] }] })), /Civica holds no value for these measures\./);
});

test("a publisher line has room for the caller's own provenance mark", () => {
  const html = render(h(MeasureRows, { ...text, intervalName: "Interval", measures: [{ ...law, provenance: h("i", null, "mark") }] }));
  assert.match(drawing(html), /A bank, 2024 <i>mark<\/i>/);
});

test("several countries get one panel and one axis per publisher", () => {
  const second = { id: "b", label: "Borduria", value: 8 };
  const html = render(h(MeasureRows, { ...text, intervalName: "Interval", measures: [{ ...freedom, estimates: [...freedom.estimates, second] }, law] }));
  assert.equal([...html.matchAll(/class="chart-axis"/g)].length, 2);
  assert.match(html, /From freer to less free/);
  assert.deepEqual(tableRows(html).map((row) => row.slice(0, 4)), [
    ["Rights", "A house, 2025", "Aland", "2"],
    ["Rights", "A house, 2025", "Borduria", "8"],
    ["Law", "A bank, 2024", "Aland", "0.00"],
  ]);
});

/* ── Bars, weights, components ──────────────────────────────────────── */

const bar = (id: string, value: number | null) => ({ id, label: id, value });

test("bars start at zero, and a shortened list keeps the selected row and says what it left out", () => {
  const html = render(h(BarList, { ...text, measure: "Votes", rowName: "Party", limit: 1, selected: "c", rows: [bar("a", 10), bar("b", 6), bar("c", 4)] }));
  assert.deepEqual(numbers(drawing(html), /<rect[^>]* x="([\d.]+)%" width="([\d.]+)%"/g), [[0, 100], [0, 40]]);
  assert.match(html, /Drawn here: 2 of 3\. The table has them all\./);
  assert.equal(tableRows(html).length, 3);
});

test("coverage bars show the gap as an open outline and print the count", () => {
  const html = render(h(BarList, { ...text, measure: "States", rowName: "Record", outOf: 194, rows: [bar("Bills", 6), bar("Leaders", null)] }));
  assert.match(drawing(html), /6 of 194/);
  assert.deepEqual(numbers(drawing(html), /<rect class="chart-bar chart-bar--(?:outline|fill)" x="([\d.]+)%" width="([\d.]+)%"/g), [[0, 100], [0, 3.09]]);
  assert.deepEqual(tableRows(html), [["Bills", "6 of 194", "188", "3.1%"], ["Leaders", "No value", "", ""]]);
  assert.throws(() => render(h(BarList, { ...text, measure: "States", rowName: "Record", outOf: 5, rows: [bar("a", 6)] })), /count it is part of/);
});

test("a bar in a table cell leaves the value as text and draws nothing for a missing one", () => {
  assert.match(render(h(BarCell, { value: 5, max: 10, children: "5" })), /<span>5<\/span><svg[^>]*aria-hidden="true".*width="50%"/);
  assert.doesNotMatch(render(h(BarCell, { value: null, max: 10, children: "No value" })), /<svg/);
});

test("weights must make a whole, and are read against equal weights", () => {
  const weights = [27, 26, 23, 24].map((weight, i) => ({ id: String(i), label: `Part ${i}`, weight }));
  assert.match(render(h(WeightsBar, { ...text, weights })), /Equal weights, 25%/);
  assert.throws(() => render(h(WeightsBar, { ...text, weights: weights.slice(1) })), /add up to 100/);
});

test("the scree chart has two panels, and only the eigenvalues carry the threshold", () => {
  const html = render(h(ScreeChart, { ...text, components: [{ id: "PC1", eigenvalue: 3, share: 0.75 }, { id: "PC2", eigenvalue: 1, share: 0.25 }] }));
  const panels = drawing(html).split('class="chart-rows"').slice(1);
  assert.equal(panels.length, 2);
  assert.match(panels[0], /Threshold, 1</);
  assert.doesNotMatch(panels[1], /Threshold/);
  // The second bar starts where the first ends.
  assert.match(panels[1], /<rect[^>]*x="75%" width="25%"/);
  // Eigenvalues 3 and 1 on an axis to 3, and the threshold between the bars' ends.
  assert.deepEqual(numbers(panels[0], /<rect[^>]* x="([\d.]+)%" width="([\d.]+)%"/g), [[0, 100], [0, 33.33]]);
  assert.match(panels[0], /<g class="chart-rule"><line x1="33\.33%"/);
  assert.deepEqual(tableRows(html), [["PC1", "3.00", "75.0%", "75.0%"], ["PC2", "1.00", "25.0%", "100.0%"]]);
});

/* ── Areas ──────────────────────────────────────────────────────────── */

test("a square's surface, not its side, is in proportion, and every place is named", () => {
  const html = render(h(AreaCompare, { ...text, selected: "a", rows: [{ id: "a", label: "Aland", area: 100 }, { id: "b", label: "Borduria", area: 400 }] }));
  const sides = [...html.matchAll(/--chart-side:([\d.]+)/g)].map(([, side]) => Number(side));
  assert.deepEqual(sides, [0.5, 1]);
  assert.deepEqual(tableRows(html), [["Aland", "100", ""], ["Borduria", "400", "4 times"]]);
  assert.throws(() => render(h(AreaCompare, { ...text, rows: [{ id: "a", label: "Aland", area: 0 }] })), /list the rest as missing/);
});

test("a comparison is rounded no further than it stays true", () => {
  assert.deepEqual([48.33, 1.22, 0.93].map(timesText), ["48 times", "1.2 times", "0.93 times"]);
});

/* ── Party positions ────────────────────────────────────────────────── */

const party = (id: string, country: string, position: PartyPosition["position"]): PartyPosition => ({ id, name: `Party ${id}`, country: { key: country, name: country }, position });
const PARTIES = [
  party("a", "Aland", { x: -1, y: 0.2, codedYear: 2019 }),
  party("a", "Aland", { x: -1, y: 0.2, codedYear: 2019 }),
  party("old", "Aland", { x: 1, y: 0.4, codedYear: 1977 }),
  party("n1", "Aland", { x: 2, y: 0.9, codedYear: 2015 }),
  party("n2", "Aland", { x: 2, y: 0.9, codedYear: 2015 }),
  party("none", "Aland", null),
  party("b", "Borduria", { x: 2, y: 0.9, codedYear: 2015 }),
];

test("old, shared and uncoded positions are left out with their reason; a party in two chambers is one party", () => {
  const { drawn, excluded } = partyPositions(PARTIES);
  assert.deepEqual(drawn.map(({ id }) => id), ["a", "b"]);
  assert.deepEqual(excluded.map(({ party: { id }, reason }) => [id, reason]), [
    ["old", "coded_too_early"],
    ["n1", "shared_position"],
    ["n2", "shared_position"],
    ["none", "not_coded"],
  ]);
});

test("the party chart names the country's parties with their year and lists the ones left out", () => {
  const axis = { title: "X", label: "X", domain: [-4, 4] as const, ticks: [-4, 0, 4] };
  const html = render(h(PartyScatter, { ...text, parties: PARTIES, initialCountry: "Aland", x: axis, y: { ...axis, title: "Y", label: "Y", domain: [0, 1], ticks: [0, 1] } }));
  assert.match(html, />Party a, 2019</);
  // −1 of −4 to 4, and 0.2 of 0 to 1 counted from the top.
  assert.match(html, /<circle class="chart-dot" cx="37\.5%" cy="80%"[^>]*data-mark="a"/);
  assert.match(html, /<circle class="chart-dot" cx="75%" cy="10%"[^>]*data-mark="b"/);
  assert.match(html, /Party old: last rated in 1977/);
  assert.match(html, /4 of 6 parties are left out/);
  assert.equal(tableRows(html).length, 6);
  assert.match(html, /role="combobox"[^>]*aria-label="Find a country in the chart"/);
  // The country being read is named, although the search does not hold its name.
  assert.match(html, /role="status">Aland: 1 party drawn\.</);
});

test("a position outside the published scale is left out, not moved to its edge", () => {
  const { drawn, excluded } = partyPositions([party("a", "Aland", { x: 9, y: 0.5, codedYear: 2019 }), party("b", "Aland", { x: 4, y: 1, codedYear: 2019 })], { scales: { x: [-4, 4], y: [0, 1] } });
  assert.deepEqual(drawn.map(({ id }) => id), ["b"]);
  assert.equal(excluded[0].reason, "outside_scale");
});

test("a party whose name has no room gets a number and a place in the key, and nothing covers a named dot", () => {
  const named = [0, 1, 2, 3, 4, 5].map((i) => ({ key: String(i), label: `A party with a long name ${i}, 2019`, x: 20 + i * 9, y: 50 + (i % 2) * 2, r: 6 }));
  const layers = nameLayers(named);
  for (const [layout, width] of [["narrow", 222], ["wide", 432], ["roomy", 792]] as const) {
    const { labels, key } = layers[layout];
    const numbered = labels.filter(({ label }) => /^\d$/.test(label));
    assert.equal(numbered.length, key.length);
    assert.deepEqual([...labels.filter((label) => !numbered.includes(label)).map(({ label }) => label), ...key].sort(), named.map(({ label }) => label));
    for (const { label, x, y, dx, dy, align } of labels) {
      const size = estimateTextWidth(label);
      const left = (x / 100) * width + dx - (align === "start" ? 0 : align === "end" ? size : size / 2);
      const top = (y / 100) * 380 + dy - LINE / 2;
      for (const dot of named) {
        const [cx, cy] = [(dot.x / 100) * width, (dot.y / 100) * 380];
        assert.ok(cx + 6 <= left || cx - 6 >= left + size || cy + 6 <= top || cy - 6 >= top + LINE, `${label} covers a dot in the ${layout} layout`);
      }
    }
  }
  assert.ok(layers.narrow.key.length > 0);
});

test("every number in the key is also in the plot, even in a pile", () => {
  for (const layer of Object.values(nameLayers(Array.from({ length: 12 }, (_, i) => ({ key: String(i), label: `Party ${i}, 2019`, x: 50 + i / 10, y: 50, r: 6 }))))) {
    const inPlot = layer.labels.map(({ label }) => label).filter((label) => /^\d+$/.test(label));
    assert.deepEqual(inPlot.map(Number).sort((a, b) => a - b), layer.key.map((_, i) => i + 1));
    assert.equal(layer.labels.length, 12);
  }
});

/* ── Every country in order, with its interval ──────────────────────── */

const curveValues = [
  { key: "b", name: "Brask", value: 0.8, interval: { low: 0.7, high: 0.9 } },
  { key: "a", name: "Arvenia", value: 0.2, interval: { low: 0.1, high: 0.35 } },
  { key: "t", name: "Tamm", value: 0.5 },
];
const curve = {
  ...text,
  measure: "Index",
  publisher: "V-Dem",
  intervalName: "68% interval",
  scale: { low: 0, high: 1, ticks: [0, 1], format: { digits: 2 } },
  values: curveValues,
  population: { count: 5, name: "states" },
};

test("an interval curve puts countries in the order of their estimates and says who has none", () => {
  const html = render(h(IntervalCurve, curve));
  assert.deepEqual(tableRows(html), [
    ["Brask", "0.80", "0.70 to 0.90"],
    ["Tamm", "0.50", "None held"],
    ["Arvenia", "0.20", "0.10 to 0.35"],
  ]);
  const [estimates] = numbers(html, /chart-curve__estimates" d="M([\d.]+) ([\d.]+)h\.01M([\d.]+) ([\d.]+)h\.01M([\d.]+) ([\d.]+)h/g);
  assert.deepEqual([estimates[0], estimates[2], estimates[4]], [16.67, 50, 83.33]);
  assert.ok(estimates[1] > estimates[3] && estimates[3] > estimates[5], "a higher estimate stands higher");
  assert.match(html, /3 of 5 states have a value; 2 have none\./);
  // Two have an interval; the third gets no bar.
  assert.equal(html.match(/chart-curve__intervals" d="([^"]*)"/)?.[1].match(/M/g)?.length, 2);
});

test("a curve whose low number is the most still rises to the right", () => {
  const html = render(h(IntervalCurve, { ...curve, intervalName: undefined, scale: { low: 2, high: 14, fromHigh: true, ticks: [14, 8, 2] }, values: [{ key: "a", name: "Arvenia", value: 14 }, { key: "b", name: "Brask", value: 2 }, { key: "t", name: "Tamm", value: 5 }] }));
  assert.deepEqual(tableRows(html).map(([name]) => name), ["Brask", "Tamm", "Arvenia"], "the freest first");
  const [estimates] = numbers(html, /chart-curve__estimates" d="M[\d.]+ ([\d.]+)h\.01M[\d.]+ ([\d.]+)h\.01M[\d.]+ ([\d.]+)h/g);
  assert.ok(estimates[0] > estimates[1] && estimates[1] > estimates[2]);
  const ticks = numbers(html, /style="top:([\d.]+)%">(\d+)</g);
  assert.ok(ticks[0][1] === 14 && ticks[2][1] === 2 && ticks[0][0] === 100 && ticks[2][0] < ticks[0][0], "14 at the foot, 2 at the top");
  // A band still has a height.
  const chosen = render(h(IntervalCurve, { ...curve, scale: { low: 2, high: 14, fromHigh: true }, selected: "b", values: [{ key: "a", name: "Arvenia", value: 14 }, { key: "b", name: "Brask", value: 4, interval: { low: 3, high: 6 } }] }));
  assert.match(chosen, /chart-curve__band"[^>]*height="[1-9]/);
});

test("a chosen country leaves the crowd, and its interval runs across the others", () => {
  const html = render(h(IntervalCurve, { ...curve, selected: "b", readable: "selected", table: { href: "/all", label: "All of them" } }));
  assert.equal(html.match(/chart-curve__estimates" d="([^"]*)"/)?.[1].match(/M/g)?.length, 2);
  assert.match(html, /chart-curve__band/);
  assert.match(html, /<strong>Brask 0\.80<\/strong>/);
  assert.match(html, /href="\/all">All of them/);
  // Only the chosen one can be read here, so no dead stops are left for the pointer.
  assert.doesNotMatch(html, /chart-anchor/);
});

/* ── Swarms of amounts ──────────────────────────────────────────────── */

const amounts = [
  { key: "s", name: "Small", value: 900 },
  { key: "m", name: "Middle", value: 100_000 },
  { key: "l", name: "Large", value: 9_000_000 },
];

test("a scale in powers of ten places equal ratios at equal distances and says so", () => {
  const html = render(h(Beeswarm, { ...text, measure: "People", powers: true, values: amounts, population: { count: 3, name: "states" } }));
  assert.match(html, /Each step along the axis is ten times the one before\./);
  const at = (key: string) => Number(html.match(new RegExp(`cx="([\\d.]+)%"[^>]*data-mark="${key}"`))?.[1]);
  // From 500 to 10 million, the nearest round ends.
  const place = (value: number) => (Math.log10(value / 500) / Math.log10(10_000_000 / 500)) * 100;
  for (const { key, value } of amounts) assert.ok(Math.abs(at(key) - place(value)) < 0.02, key);
  assert.match(html, />1,000<.*>1M<.*>10M</);
  // A figure rounded down to nothing is still a figure.
  const withZero = render(h(Beeswarm, { ...text, measure: "Area", powers: true, values: [{ key: "x", name: "Rock", value: 0 }, ...amounts], population: { count: 4, name: "states" } }));
  assert.match(withZero, /Not drawn, because its figure rounds to zero, which has no place on this scale: Rock\./);
  assert.match(withZero, /4 of 4 states have a value/);
  assert.doesNotMatch(drawing(withZero), /data-mark="x"/);
});

test("Beeswarm keeps scale and coverage caveats visible and tucks dot-height and median notes behind InfoNote", () => {
  const html = render(h(Beeswarm, { ...text, measure: "People", powers: true, values: amounts, population: { count: 4, name: "states" } }));
  const notesMatch = html.match(/<div class="chart-figure__notes">([\s\S]*?)<\/div>/);
  assert.ok(notesMatch, "expected visible notes block");
  assert.match(notesMatch[1], /3 of 4 states have a value, 1 has none\./);
  assert.match(notesMatch[1], /Each step along the axis is ten times the one before\./);
  assert.doesNotMatch(notesMatch[1], /Height only keeps the dots apart\./);
  const infoMatch = html.match(/<div class="info-note__body">([\s\S]*?)<\/div>/);
  assert.ok(infoMatch, "expected InfoNote body");
  assert.match(infoMatch[1], /Height only keeps the dots apart\. Civica calculated the median\./);
});

test("a value beyond the axis stands open at its end, is named, and counts for the median", () => {
  const html = render(h(Beeswarm, { ...text, measure: "Prices", drawTo: 50, format: { unit: "%" }, values: [{ key: "a", name: "Arvenia", value: 1 }, { key: "b", name: "Brask", value: 3 }, { key: "t", name: "Tamm", value: 220 }], population: { count: 3, name: "states" } }));
  assert.match(html, /Open dot at the end of the axis, above 50%: Tamm 220%\./);
  assert.match(drawing(html), /chart-dot--hollow"[^>]*cx="100%"[^>]*data-mark="t"/);
  assert.doesNotMatch(drawing(html), /chart-dot--hollow"[^>]*data-mark="b"/);
  // The key says what an open dot is.
  assert.match(html, />Tamm 220%</);
  assert.match(html, />Above 50%</);
  const two = render(h(Beeswarm, { ...text, measure: "Prices", drawTo: 50, format: { unit: "%" }, values: [{ key: "a", name: "Arvenia", value: 1 }, { key: "b", name: "Brask", value: 90 }, { key: "t", name: "Tamm", value: 220 }], population: { count: 3, name: "states" } }));
  assert.match(drawing(two), />Tamm 220%, and 1 more</);
  assert.match(html, /Median 3%/);
  assert.deepEqual(tableRows(html).at(-1), ["Tamm", "220%"]);
});

test("a whole world of dots stays short on a phone, under its names and clear of its gridlines", () => {
  // 190 values, half of them within three points of the middle one, like a year of growth.
  const crowd = Array.from({ length: 190 }, (_, i) => ({ key: `c${i}`, name: `Country ${i}`, value: 3 + ((i * 37) % 190 - 94.5) * Math.abs((i * 37) % 190 - 94.5) * 0.0013 }));
  const html = drawing(render(h(Beeswarm, { ...text, measure: "Growth", domain: [-20, 20], values: crowd, population: { count: 194, name: "states" } })));
  const height = Number(html.match(/--chart-h-narrow:(\d+(?:\.\d+)?)px/)?.[1]);
  // With the axis and its title under it, about 320 pixels.
  assert.ok(height <= 280, `${height} px`);
  const narrow = html.slice(html.indexOf('<span class="chart-layer" data-layouts="narrow">'));
  const names = [...narrow.slice(0, narrow.indexOf("Median")).matchAll(/--chart-y:([\d.]+)%[^>]*>Country/g)].map(([, y]) => (Number(y) / 100) * height + LINE / 2);
  // One size for all of them, said once: a page with a world of dots repeats everything it says of each.
  const sizes = [...html.matchAll(/--chart-r-narrow:([\d.]+)px/g)].map(([, r]) => Number(r));
  assert.equal(sizes.length, 1);
  const tops = [...html.matchAll(/--chart-cy-narrow:([\d.]+)%/g)].map(([, cy]) => (Number(cy) / 100) * height - sizes[0]);
  assert.equal(tops.length, 190);
  assert.ok(Math.min(...tops) - Math.max(...names) >= 8, "no name touches a dot");
  const grid = [...html.matchAll(/<g class="chart-grid"><line [^>]*y1="([\d.]+)%"/g)].map(([, y1]) => Number(y1));
  assert.equal(grid.length, 2);
  assert.ok((grid[1] / 100) * height >= Math.max(...names) - 0.1, "no gridline runs through a name");
});

test("a place without a shape keeps its column, its figure and the reason", () => {
  const html = render(h(AreaCompare, { ...text, columns: true, rows: [{ id: "a", label: "Arvenia", area: 400, color: "var(--series-1)" }, { id: "v", label: "Vale", area: 0, areaText: "under 1", undrawn: "Too small to draw" }] }));
  assert.match(drawing(html), /Too small to draw<\/span><span class="chart-areas__name">Vale<\/span><span class="chart-areas__value">under 1</);
  assert.deepEqual(tableRows(html).at(-1), ["Vale", "under 1"]);
  assert.throws(() => render(h(AreaCompare, { ...text, rows: [{ id: "v", label: "Vale", area: 0 }] })), RangeError);
});

test("a swarm can shade the stretch its title speaks of", () => {
  const html = render(h(Beeswarm, { ...text, measure: "Change", band: { from: -1, to: 1, label: "Within 1 point" }, domain: [-4, 4], values: [{ key: "a", name: "Arvenia", value: -4 }, { key: "b", name: "Brask", value: 0 }], population: { count: 2, name: "states" } }));
  assert.match(html, /data-kind="period" style="left:37\.5%;width:25%"/);
  assert.match(html, /Within 1 point/);
});

test("a divided bar prints every part and refuses parts that leave some out", () => {
  const parts = [{ id: "a", label: "One source", value: 13 }, { id: "b", label: "Several", value: 4 }, { id: "c", label: "Independent", value: 1 }];
  const html = render(h(DividedBar, { ...text, measure: "Facts", rowName: "Behind it", parts, whole: 18 }));
  for (const { label, value } of parts) assert.match(html, new RegExp(`${label}[^]*?<b>${value}</b>`));
  assert.match(html, /<th scope="row">Several<\/th><td data-numeric="">4<\/td><td data-numeric="">22\.2%/);
  assert.throws(() => render(h(DividedBar, { ...text, measure: "Facts", rowName: "Behind it", parts: parts.slice(0, 2), whole: 18 })), /add up to 17, not 18/);
});

test("a swarm colors dots along the sequential or diverging ramp by default, and by continent when switched", () => {
  const grouped = [
    { key: "uy", name: "Uruguay", value: -5, group: "South America" },
    { key: "de", name: "Germany", value: 0, group: "Europe" },
    { key: "jp", name: "Japan", value: 12, group: "Asia" },
  ];
  const seqHtml = render(h(Beeswarm, { ...text, measure: "Score", values: grouped, population: { count: 3, name: "states" } }));
  assert.match(seqHtml, /var\(--seq-/);
  assert.match(seqHtml, /class="chart-ramp"/);
  assert.match(seqHtml, /linear-gradient\(in oklab to right/);

  const divHtml = render(h(Beeswarm, { ...text, measure: "Change, %", format: { digits: 1, unit: "%" }, ramp: "diverging", center: 0, values: grouped, population: { count: 3, name: "states" } }));
  assert.match(divHtml, /data-s="b[12]"|var\(--below-/);
  assert.match(divHtml, /var\(--reference\)/);
  assert.match(divHtml, /data-s="a[12]"|var\(--above-/);
  assert.match(divHtml, /12\.0%/);

  const groupHtml = render(h(Beeswarm, { ...text, measure: "Score", values: grouped, colorBy: "group", onColorByChange: () => {}, population: { count: 3, name: "states" } }));
  assert.match(groupHtml, /--chart-mark:var\(--region-asia\)/);
  assert.match(groupHtml, /--chart-mark:var\(--region-europe\)/);
  assert.match(groupHtml, /--chart-mark:var\(--region-samerica\)/);
  assert.match(groupHtml, /By continent/);
});

test("strip distributions color other countries along the ramp while keeping the selected country distinct", () => {
  const html = render(
    h(StripDistribution, {
      ...text,
      selected: { key: "uy", name: "Uruguay" },
      population: { count: 3, name: "states" },
      strips: [
        {
          id: "score",
          label: "Example index",
          domain: [0, 100],
          values: [
            { key: "lo", name: "Low", value: 10 },
            { key: "uy", name: "Uruguay", value: 55 },
            { key: "hi", name: "High", value: 95 },
          ],
        },
      ],
    }),
  );
  assert.match(html, /data-s="1"|var\(--seq-1\)/);
  assert.match(html, /data-s="4"|var\(--seq-5\)/);
  assert.match(html, /data-selected=""/);
});
