import "../ignore-css";

import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  ChangeDumbbell,
  ChangeSlope,
  EventSteps,
  EventTrajectories,
  IndicatorPanels,
  Sparkline,
  TenureOverview,
  TenureTimeline,
  timeInOffice,
  type IndicatorPanel,
} from ".";
import { changesOf } from "./differences";
import { peakOf } from "./EventTrajectories";
import { layoutStems, sortHolders, type Stem } from "./holders";
import { missingYears, observedIn, placeNames, yearList, yearWindow } from "./years";

const render = (element: ReactElement) => renderToStaticMarkup(element);
/** What a reader sees or hears, tags removed. */
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
/** The drawing without the table that follows it. */
const drawingOf = (html: string) => html.slice(0, html.indexOf("<details"));
const frame = { description: "How to read it.", source: "Source: the publisher." };

/* ── Years ───────────────────────────────────────────────────────── */

test("the window covers every observed year and ignores years listed without a value", () => {
  assert.deepEqual(yearWindow([[{ year: 1990, value: null }, { year: 1996, value: 1 }], [{ year: 2024, value: 2 }]]), [1996, 2024]);
  assert.equal(yearWindow([[{ year: 1990, value: null }], []]), null);
});

test("a single observed year still gives the axis a length", () => {
  assert.deepEqual(yearWindow([[{ year: 2020, value: 5 }]]), [2019, 2020]);
});

test("years without a value are found at the publisher's cadence", () => {
  const rows = [1996, 1998, 2000, 2002, 2003].map((year) => ({ year, value: 1 }));
  assert.deepEqual(missingYears(rows, 1), [1997, 1999, 2001]);
  assert.deepEqual(missingYears(rows, 2), []);
});

test("lists of years read as words", () => {
  assert.equal(yearList([1997]), "1997");
  assert.equal(yearList([1991, 1992]), "1991 and 1992");
  assert.equal(yearList([2001, 1997, 1999, 2000]), "1997 and 1999 to 2001");
});

test("zero is an observed value", () => {
  assert.deepEqual(observedIn([{ year: 2000, value: 0 }, { year: 2001, value: null }], [2000, 2001]).map(({ year }) => year), [2000]);
});

test("names beside line ends never overlap, and the plot grows when they need more room", () => {
  const rows = ["Uruguay", "Saint Vincent and the Grenadines", "Chile", "Peru", "Ecuador"].map((label, i) => ({ key: label, label, y: 50 + i }));
  const { height, centres } = placeNames(rows, { height: 60, width: 80 });
  assert.ok(height > 60);
  const tops = rows.map(({ key }) => centres.get(key) as number);
  for (let i = 1; i < tops.length; i += 1) assert.ok(tops[i] - tops[i - 1] >= 18, `${tops}`);
  assert.ok(tops[0] >= 9 && tops[tops.length - 1] <= height - 9);
});

/* ── Indicator panels ────────────────────────────────────────────── */

const estimate: IndicatorPanel = {
  id: "rl",
  measure: "Rule of Law",
  publisher: "World Bank",
  range: [-2.5, 2.5],
  reading: "Higher means stronger rule of law",
  format: { digits: 2 },
  intervalName: "90% interval",
  values: {
    uy: [{ year: 1996, value: 0.54 }, { year: 1998, value: 0.52 }, { year: 2002, value: 0.71 }, { year: 2003, value: 0.67 }, { year: 2004, value: 0.95, low: 0.7, high: 1.2 }],
    cl: [{ year: 1996, value: 1.1 }, { year: 1997, value: 1.2 }, { year: 1998, value: 1.3 }],
  },
};
const rating: IndicatorPanel = {
  id: "fr",
  measure: "Rights rating",
  publisher: "Another publisher",
  range: [1, 7],
  reading: "Lower means freer",
  values: { uy: [{ year: 2003, value: 2 }, { year: 2004, value: 1 }] },
};
const one = (panels: IndicatorPanel[], more = {}) =>
  render(h(IndicatorPanels, { ...frame, title: "One country", countries: [{ key: "uy", label: "Uruguay" }], panels, ...more }));

test("each panel names its publisher, full scale and direction, and prints the latest value with its year and interval", () => {
  const text = textOf(drawingOf(one([estimate, rating])));
  for (const words of ["World Bank", "−2.5 to 2.5. Higher means stronger rule of law.", "1 to 7. Lower means freer.", "0.95 2004 0.70 to 1.20 90% interval", "No interval held"]) {
    assert.ok(text.includes(words), words);
  }
});

test("an inverted scale is said in words and never flipped", () => {
  const html = drawingOf(one([rating]));
  // The low end, 1, is at the bottom although it is the freer one.
  assert.match(html, /style="top:100%">1</);
  assert.match(html, /style="top:0%">7</);
});

test("the line stops at missing years and the notes name them", () => {
  const html = drawingOf(one([estimate]));
  const line = /<path class="chart-line" d="([^"]+)"/.exec(html)?.[1] ?? "";
  assert.equal(line.match(/M/g)?.length, 1, "only 2002 to 2004 are joined");
  assert.match(textOf(html), /Rule of Law has no value for 1997 and 1999 to 2001\. The line stops there\./);
});

test("the same year sits at the same place in every panel", () => {
  const html = drawingOf(one([estimate, rating]));
  const at = [...html.matchAll(/<line class="chart-anchor" x1="([^"]+)"[^>]*data-mark="2003"/g)].map((match) => match[1]);
  assert.equal(at.length, 2);
  assert.equal(at[0], at[1]);
  assert.equal(html.match(/--time-gutter/g)?.length, 1);
});

test("a panel without data keeps its place and gives the reason", () => {
  const html = one([estimate, { ...rating, values: {}, absence: { status: "withheld", reason: "The publisher does not allow republication." } }]);
  assert.match(textOf(html), /Rights rating Another publisher .* Withheld The publisher does not allow republication\./);
});

test("with nothing to draw anywhere the figure says so and has no axis", () => {
  const html = one([{ ...estimate, values: {} }]);
  assert.match(textOf(html), /Civica holds no value/);
  assert.doesNotMatch(html, /<svg/);
});

test("a period is shaded once the series has begun, and never beyond the last year", () => {
  const period = (from: number, to: number) => drawingOf(one([estimate], { periods: [{ from, to, label: "Period" }] }));
  assert.match(period(2002, 2003), /data-kind="period" style="left:[\d.]+%;width:12\.\d+%"/);
  for (const outside of [period(1980, 1990), period(2010, 2015)]) assert.doesNotMatch(outside, /data-kind="period"|>Period</);
});

test("the table holds every year, also those outside the drawn window", () => {
  const html = one([estimate], { years: [2002, 2004] });
  assert.match(textOf(html), /goes back to 1996; the table has the years before 2002/);
  assert.match(html, /<th scope="row">1996<\/th><td data-numeric="">0\.54<\/td>/);
  assert.match(html, /0\.95 \(0\.70 to 1\.20\)/);
});

test("several countries are named with their latest value and year, and one without data is named too", () => {
  const html = render(
    h(IndicatorPanels, {
      ...frame,
      title: "Three countries",
      countries: [{ key: "uy", label: "Uruguay" }, { key: "cl", label: "Chile" }, { key: "zz", label: "Borduria" }],
      panels: [estimate],
    }),
  );
  const text = textOf(drawingOf(html));
  assert.match(text, /Uruguay 0\.95 2004/);
  assert.match(text, /Chile 1\.30 1998/);
  assert.match(text, /No value held: Borduria/);
  assert.match(html, /<th scope="row">Rule of Law, 1997<\/th><td data-numeric="">No value<\/td><td data-numeric="">1\.20<\/td><td data-numeric="">No value<\/td>/);
});

/* ── Change ──────────────────────────────────────────────────────── */

const items = [
  { id: "a", label: "Aland", from: 0.1, to: 0.3 },
  { id: "b", label: "Borduria", from: 0.5, to: -0.25, selected: true },
  { id: "c", label: "Cagliostro", from: null, to: 1 },
  { id: "d", label: "Dalmasca", from: 1, to: 1 },
];
const changeProps = { ...frame, title: "Change", dates: ["2004", "2024"] as const, items, scale: { range: [-2.5, 2.5] as const, title: "Estimate" }, format: { digits: 2 } };

test("a change equals the difference of the two printed values", () => {
  const { drawn, missing } = changesOf(items, 2);
  assert.deepEqual(drawn.map(({ id, change }) => [id, change]), [["a", 0.2], ["d", 0], ["b", -0.75]]);
  assert.deepEqual(missing.map(({ id }) => id), ["c"]);
  assert.deepEqual(changesOf([{ id: "x", label: "x", from: 0.004, to: 0.006 }], 2).drawn[0].change, 0.01);
});

for (const [name, form] of [["dumbbell", ChangeDumbbell], ["slope", ChangeSlope]] as const) {
  test(`the ${name} prints signed changes, says who subtracted, and names what it cannot draw`, () => {
    const html = render(h(form, changeProps));
    const drawing = textOf(drawingOf(html));
    for (const words of ["+0.20", "−0.75", "Change is Civica’s subtraction of the publisher’s two values.", "Not drawn, because there is no value for 2004: Cagliostro."]) {
      assert.ok(drawing.includes(words), words);
    }
    assert.match(html, /<th scope="row">Cagliostro<\/th><td data-numeric="">No value<\/td><td data-numeric="">1\.00<\/td><td data-numeric="">Not calculated<\/td>/);
    assert.doesNotMatch(html, /success|danger|warn/);
  });
}

test("a stated range of the change is drawn from the earlier value and printed in the table", () => {
  const html = render(h(ChangeDumbbell, { ...changeProps, rangeName: "Range with neighbouring years", items: [{ id: "a", label: "Aland", from: 0, to: 1, range: { low: 0.5, high: 1.25 } }] }));
  assert.match(html, /class="time-whisker" x1="60%" x2="75%"/);
  assert.match(textOf(html), /Range with neighbouring years .*\+0\.50 to \+1\.25/);
});

/* ── Stages and trajectories ─────────────────────────────────────── */

const steps = ["Draft", "Committee", "Lower Floor", "Upper House", "Enacted"];

test("a stage is stated in words and marked in the list", () => {
  const html = render(h(EventSteps, { steps, current: 2, label: "Progress of a bill" }));
  assert.match(textOf(html), /Stage 3 of 5: Lower Floor/);
  assert.match(html, /<ol aria-label="Progress of a bill">/);
  assert.equal(html.match(/aria-current="step"/g)?.length, 1);
  assert.match(textOf(html), /Committee , earlier stage Lower Floor , current stage Upper House , later stage/);
  assert.doesNotMatch(html, /tabindex/i);
});

test("a stage the record does not give is never shown as the first one", () => {
  for (const current of [null, 9, -1]) {
    const html = render(h(EventSteps, { steps, current, label: "Progress of a bill" }));
    assert.match(textOf(html), /Stage not recorded/);
    assert.doesNotMatch(html, /aria-current|data-state="(current|earlier)"/);
  }
});

test("the furthest sample keeps its sign, and ties go to the earliest day", () => {
  assert.deepEqual(peakOf([{ day: 0, value: 2 }, { day: 7, value: -9 }, { day: 14, value: 9 }]), { day: 7, value: -9 });
  assert.equal(peakOf([]), null);
});

test("trajectories name the event, the furthest value of each measure and the measures without samples", () => {
  const html = render(
    h(EventTrajectories, {
      ...frame,
      title: "After the event",
      event: "Vote, Feb 1, 2021",
      range: [-15, 10],
      threshold: 1,
      rows: [
        { id: "a", label: "First", samples: [{ day: 30, value: -8.25 }, { day: -30, value: 0 }, { day: 0, value: -1 }] },
        { id: "b", label: "Second", samples: [] },
      ],
    }),
  );
  const text = textOf(drawingOf(html));
  for (const words of ["Vote, Feb 1, 2021", "day +30", "Within 1 of zero: no change", "No samples are kept for Second. That does not mean no effect."]) assert.ok(text.includes(words), words);
  assert.match(html, /<th scope="row">Day −30<\/th><td data-numeric="">0\.0<\/td><td data-numeric="">No sample<\/td>/);
});

/* ── Tenure ──────────────────────────────────────────────────────── */

const AS_OF = "2026-12-08";

test("time in office counts completed time, no finer than the record", () => {
  assert.equal(timeInOffice("2025-03-01", AS_OF), "1 year, 9 months");
  assert.equal(timeInOffice("2024-12-08", AS_OF), "2 years");
  assert.equal(timeInOffice("2024-12-09", AS_OF), "1 year, 11 months");
  assert.equal(timeInOffice("2026-12-01", AS_OF), "less than a month");
  assert.equal(timeInOffice("2023-06", AS_OF), "about 3 years");
  assert.equal(timeInOffice(2012, AS_OF), "13 to 14 years");
  assert.equal(timeInOffice(2026, AS_OF), "less than a year");
});

const people = [
  { id: "u", name: "Undated Person", office: "Speaker", start: null },
  { id: "n", name: "New Person", start: "2026-12-01" },
  { id: "o", name: "Old Person", start: "1979-08-03" },
  { id: "y", name: "Year Person", start: 2003 },
  { id: "f", name: "Future Person", start: "2027-01-15" },
];

test("people are sorted by start, and those the axis cannot hold are kept apart", () => {
  const { dated, undated, upcoming } = sortHolders(people, AS_OF);
  assert.deepEqual([dated, undated, upcoming].map((group) => group.map(({ id }) => id)), [["o", "y", "n"], ["u"], ["f"]]);
});

for (const [name, form] of [["timeline", TenureTimeline], ["overview", TenureOverview]] as const) {
  test(`the ${name} lists people without a start date in words, with no mark on the axis`, () => {
    const html = render(h(form, { ...frame, title: "Time in office", people, asOf: AS_OF }));
    const drawing = drawingOf(html);
    assert.match(textOf(drawing), /No start date on record Undated Person, Speaker/);
    assert.match(textOf(drawing), /Takes office later Future Person, Jan 15, 2027/);
    assert.doesNotMatch(drawing, /data-mark="[uf]"/);
    for (const id of ["o", "y", "n"]) assert.match(drawing, new RegExp(`data-mark="${id}"`));
    assert.match(html, /<th scope="row">Undated Person<\/th>.*?Start date not recorded.*?Not known/);
  });
}

const stems = (count: number): Stem[] =>
  Array.from({ length: count }, (_, i) => ({ key: `${i}`, label: `Person number ${i}, Some Country, 19${10 + (i % 80)}`, x: ((i + 0.5) / count) * 100, y: 100 / (1 + i * 0.4) }));

for (const [count, width] of [[189, 440], [189, 230], [40, 230], [9, 230]] as const) {
  test(`${count} stems in ${width}px: no name touches another name or a stem`, () => {
    const all = stems(count);
    const height = 380;
    const named = 8;
    const selected = String(Math.max(named, count - Math.ceil(count / 4)));
    const layout = layoutStems(all, { named, selected, width, height });
    const px = (stem: Stem) => (stem.y / 100) * height;
    const lowestFirst = [...layout.labels].reverse();
    const next = all[named];
    assert.ok(lowestFirst[0].top - 8 >= px(next), "clear of the first stem without a name");
    for (let i = 1; i < lowestFirst.length; i += 1) {
      assert.ok(lowestFirst[i].top - 8 >= lowestFirst[i - 1].top - 8 + lowestFirst[i - 1].lines * 16 - 0.01, "names are apart");
    }
    for (const [i, label] of layout.labels.entries()) assert.ok(label.top >= px(all[i]) - 0.01, "a name is never above the foot of its stem");
    const mark = all[Number(selected)];
    assert.ok(layout.selected);
    const left = (mark.x / 100) * width + layout.selected.dx;
    assert.ok(left >= 0, `${left}`);
    for (const stem of all) if ((stem.x / 100) * width >= left) assert.ok(px(stem) <= layout.selected.y - layout.selected.half, "the selected name clears the stems above it");
  });
}

/* ── Sparkline ───────────────────────────────────────────────────── */

test("a sparkline says its first and last value, and has no tab stop", () => {
  const html = render(h(Sparkline, { label: "Rule of Law", points: estimate.values.uy, years: [1996, 2024], range: [-2.5, 2.5], format: { digits: 2 } }));
  assert.match(textOf(html), /Rule of Law: 0\.54 in 1996, 0\.95 in 2004/);
  assert.match(html, /<svg[^>]*aria-hidden="true"/);
  assert.doesNotMatch(html, /tabindex/i);
});

test("a sparkline keeps the given years and range, so rows compare", () => {
  const html = render(h(Sparkline, { label: "Score", points: [{ year: 2010, value: 50 }, { year: 2011, value: 100 }], years: [2000, 2020], range: [0, 100] }));
  assert.match(html, /d="M50(\.\d+)? 50L55(\.\d+)? 0"/);
});

test("a sparkline without values says so", () => {
  assert.match(textOf(render(h(Sparkline, { label: "Score", points: [{ year: 2010, value: null }], years: [2000, 2020], range: [0, 100] }))), /No values/);
});
