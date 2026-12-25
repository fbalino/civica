import "@/components/charts/ignore-css";

import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { estimateTextWidth, LAYOUT_WIDTH } from "@/lib/charts";
import {
  AreaCompare,
  BarCell,
  BarList,
  Beeswarm,
  IntervalRows,
  MeasureRows,
  partyPositions,
  PartyScatter,
  ScreeChart,
  StripDistribution,
  WeightsBar,
  type PartyPosition,
} from ".";
import { timesText } from "./AreaCompare";
import { nameLayers } from "./PartyScatter";
import { LINE, stackLabels, type ValueLabel } from "./spread";
import { extremeText, summarize } from "./summary";

const render = (element: ReactElement) => renderToStaticMarkup(element);
const text = { title: "A finding", description: "What is drawn.", source: "Source: the publisher." };
/** The rows of the table equivalent, as text. */
const tableRows = (html: string) =>
  [...html.slice(html.indexOf("<tbody>")).matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row]) =>
    [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, cell]) => cell.replace(/<[^>]+>/g, "")),
  );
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
  assert.equal(LINE, 16);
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
  assert.equal([...html.matchAll(/<circle[^>]*var\(--chart-selected\)/g)].length, 1);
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
  assert.equal([...html.matchAll(/x1="100%"[^>]*data-mark="Borduria"/g)].length, 2);
  assert.deepEqual(tableRows(html)[0], ["Aland", "2", "No value"]);
});

/* ── Intervals ──────────────────────────────────────────────────────── */

const scale = { low: -2.5, high: 2.5, format: { digits: 2 } };

test("interval rows print the estimate and interval in the table and never invent either", () => {
  const html = render(
    h(IntervalRows, {
      ...text,
      measure: "Estimate",
      intervalName: "90% interval",
      scale,
      rows: [
        { id: "a", label: "Aland", value: 1, interval: { low: 0.5, high: 1.5 } },
        { id: "b", label: "Borduria", value: -1 },
        { id: "c", label: "Syldavia", value: null, absence: "not covered in 2024" },
      ],
    }),
  );
  assert.deepEqual(tableRows(html), [
    ["Aland", "1.00", "0.50 to 1.50"],
    ["Borduria", "−1.00", "Not published"],
    ["Syldavia", "No value", ""],
  ]);
  assert.equal([...drawing(html).matchAll(/<circle/g)].length, 2);
  assert.equal([...drawing(html).matchAll(/<rect/g)].length, 1);
  assert.match(html, /Syldavia: not covered in 2024\./);
});

test("an interval past the publisher's nominal range widens the scale instead of leaving the plot", () => {
  const html = render(h(IntervalRows, { ...text, measure: "Estimate", intervalName: "90% interval", scale, rows: [{ id: "a", label: "Aland", value: -2.4, interval: { low: -2.8, high: -2 } }] }));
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
  assert.match(drawing(html), /no interval/);
  assert.doesNotMatch(html, /chart-axis"/);
  assert.match(html, /<circle[^>]*cx="0%"/, "the low, freer end stays on the left");
  assert.match(html, /<circle[^>]*cx="50%"/);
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
  assert.equal([...drawing(html).matchAll(/<rect[^>]*x="0%"/g)].length, 2);
  assert.match(html, /Drawn here: 2 of 3\. The table has them all\./);
  assert.equal(tableRows(html).length, 3);
});

test("coverage bars show the gap as an open outline and print the count", () => {
  const html = render(h(BarList, { ...text, measure: "States", rowName: "Record", outOf: 194, rows: [bar("Bills", 6), bar("Leaders", null)] }));
  assert.match(drawing(html), /6 of 194/);
  assert.match(html, /chart-bar--outline/);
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
  assert.match(drawing(html), />Party a, 2019</);
  assert.match(html, /Party old: last coded in 1977/);
  assert.match(html, /4 of 6 parties are left out/);
  assert.equal(tableRows(html).length, 6);
  assert.match(html, /<label[^>]*for="([^"]+)">Country<\/label><select[^>]*id="\1"/);
});

test("a party whose name has no room gets a number and a place in the key, and nothing covers a dot", () => {
  const named = [0, 1, 2, 3].map((i) => ({ key: String(i), label: `A party with a long name ${i}, 2019`, x: 30 + i * 12, y: 50 + (i % 2) * 2 }));
  const others = Array.from({ length: 40 }, (_, i) => ({ x: (i * 37) % 100, y: (i * 23) % 100 }));
  const layers = nameLayers(named, others);
  for (const [layout, width] of [["narrow", 222], ["wide", 432], ["roomy", 792]] as const) {
    const { labels, key } = layers[layout];
    const numbers = labels.filter(({ label }) => /^\d$/.test(label));
    assert.equal(numbers.length, key.length);
    assert.deepEqual([...labels.filter((label) => !numbers.includes(label)).map(({ label }) => label), ...key].sort(), named.map(({ label }) => label));
    for (const { label, x, y, dx, dy, align } of labels) {
      const size = estimateTextWidth(label);
      const left = (x / 100) * width + dx - (align === "start" ? 0 : align === "end" ? size : size / 2);
      const top = (y / 100) * 380 + dy - LINE / 2;
      for (const dot of [...others.map((other) => ({ ...other, r: 2.5 })), ...named.map((target) => ({ ...target, r: 6 }))]) {
        const [cx, cy] = [(dot.x / 100) * width, (dot.y / 100) * 380];
        const apart = cx + dot.r <= left || cx - dot.r >= left + size || cy + dot.r <= top || cy - dot.r >= top + LINE;
        assert.ok(apart, `${label} covers a dot in the ${layout} layout`);
      }
    }
  }
  assert.ok(layers.narrow.key.length > 0);
});

test("dots on top of each other keep the whole key even when some numbers find no room", () => {
  const pile = nameLayers(Array.from({ length: 12 }, (_, i) => ({ key: String(i), label: `Party ${i}, 2019`, x: 50 + i / 10, y: 50 }))).narrow;
  const names = pile.labels.filter(({ label }) => label.startsWith("Party"));
  assert.equal(names.length + pile.key.length, 12);
});
