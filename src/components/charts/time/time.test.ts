import "../ignore-css";

import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  ChangeDumbbell,
  EventSteps,
  EventTrajectories,
  IndicatorPanels,
  Sparkline,
  TenureOverview,
  TenureTimeline,
  timeInOffice,
  type IndicatorPanel,
} from ".";
import { changesOf, printsApart } from "./differences";
import { peakOf } from "./EventTrajectories";
import { CALLOUT_GAP, pileByYear, placeCallouts, sortHolders } from "./holders";
import { EDGE_TICK, estimateTextWidth, formatChartValue, LAYOUT_WIDTH } from "@/lib/charts";
import { yearTicks } from "./Tenure";
import { missingYears, placeNames, yearList, yearWindow } from "./years";

const render = (element: ReactElement) => renderToStaticMarkup(element);
/** What a reader sees or hears, tags removed. */
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
/** The drawing without the table that follows it. */
const drawingOf = (html: string) => html.slice(0, html.indexOf("<details"));
/** Every attribute `name` of the elements a pattern finds, as numbers. */
const numbers = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match.slice(1).map(Number));
const LINES = /<path class="chart-line"[^>]* d="([^"]+)"/g;
const linesOf = (html: string) => [...html.matchAll(LINES)].map(([, d]) => d);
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

test("a year the publisher lists without a value is missing at any cadence", () => {
  const rows = [{ year: 2000, value: 1 }, { year: 2001, value: null }, { year: 2002, value: 0 }];
  assert.deepEqual(missingYears(rows, 1), [2001]);
  assert.deepEqual(missingYears(rows, 2), [2001]);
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
  for (const words of ["World Bank", "−2.5 to 2.5. Higher means stronger rule of law.", "1 to 7. Lower means freer.", "0.95 2004 0.70 to 1.20 90% interval"]) {
    assert.ok(text.includes(words), words);
  }
});

test("a missing interval is said once for the figure, not under every value", () => {
  assert.match(textOf(one([estimate, rating])), /No interval is drawn for Rights rating\./);
  const none = textOf(one([rating, { ...rating, id: "other", measure: "Another rating" }]));
  assert.equal(none.match(/no interval/gi)?.length, 1);
  assert.match(none, /No interval is drawn around these values\./);
  assert.doesNotMatch(textOf(one([estimate])), /no interval/i);
});

test("an inverted scale is said in words and never flipped", () => {
  const html = drawingOf(one([rating]));
  // The low end, 1, is at the bottom although it is the freer one.
  assert.match(html, /style="top:100%">1</);
  assert.match(html, /style="top:0%">7</);
});

test("the line stops at missing years and the notes name them", () => {
  const html = drawingOf(one([estimate]));
  // The window is 1996 to 2004, so 2002 is 2,192 of 2,922 days along, and 0.71 of −2.5 to 2.5 is 35.8% from the top.
  assert.deepEqual(linesOf(html), ["M75.02 35.8L87.51 36.6L100 31"], "only 2002 to 2004 are joined");
  assert.deepEqual(numbers(html, /<circle class="chart-dot" cx="([\d.]+)%" cy="([\d.]+)%" r="3"/g), [[0, 39.2], [25.02, 39.6]], "1996 and 1998 stand alone");
  assert.match(textOf(html), /Rule of Law has no value for 1997 and 1999 to 2001\. The line stops there\./);
});

test("an empty year breaks the line of a publisher with a longer cadence too", () => {
  const values = { uy: [{ year: 2000, value: 1 }, { year: 2001, value: null }, { year: 2002, value: 3 }] };
  const html = drawingOf(one([{ ...rating, cadence: 2, values }]));
  assert.deepEqual(linesOf(html), []);
  assert.match(textOf(html), /Rights rating has no value for 2001\./);
  assert.deepEqual(linesOf(drawingOf(one([{ ...rating, cadence: 2, values: { uy: [values.uy[0], values.uy[2]] } }]))), ["M0 100L100 66.67"]);
});

test("a published interval is drawn from its low to its high end", () => {
  // 2004 has the only interval, 0.70 to 1.20, at the right edge.
  assert.deepEqual(numbers(drawingOf(one([estimate])), /class="time-interval"[^>]*? x="([\d.]+)%" y="([\d.]+)%" height="([\d.]+)%"/g), [[100, 26, 10]]);
  const banded = { ...estimate, values: { uy: [{ year: 2000, value: 0, low: -1, high: 1 }, { year: 2001, value: 0, low: -1, high: 2 }] } };
  assert.match(one([banded]), /<path class="chart-area" d="M0 30L100 10L100 70L0 70Z"/);
});

test("two publishers with the same measure stay apart in the table and the readings", () => {
  const html = one([estimate, { ...rating, measure: "Rule of Law" }]);
  assert.match(html, /<th scope="col" data-numeric="">Rule of Law, World Bank<\/th><th scope="col" data-numeric="">Rule of Law, Another publisher<\/th>/);
});

test("when nothing can be drawn every panel's reason is given", () => {
  const reasons = ["The first is withheld.", "The second is withheld."].map((reason, i) => ({ ...(i ? rating : estimate), values: {}, absence: { status: "withheld", reason } as const }));
  const text = textOf(one(reasons));
  for (const words of ["Rule of Law: The first is withheld.", "Rights rating: The second is withheld."]) assert.ok(text.includes(words), text);
});

test("the same year sits at the same place in every panel", () => {
  const html = drawingOf(one([estimate, rating]));
  const at = [...html.matchAll(/<line class="chart-anchor" x1="([^"]+)"[^>]*data-mark="2003"/g)].map((match) => match[1]);
  assert.equal(at.length, 2);
  assert.deepEqual(at, ["87.51%", "87.51%"]);
  assert.equal(html.match(/--time-gutter/g)?.length, 1);
});

test("a panel without data keeps its place and gives the reason", () => {
  const html = one([estimate, { ...rating, values: {}, absence: { status: "withheld", reason: "The publisher does not allow republication." } }]);
  assert.match(textOf(html), /Rights rating Another publisher .* Withheld .*The publisher does not allow republication\./);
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
  // Said once for a country that no panel has.
  assert.doesNotMatch(text, /No value for these years/);
  assert.match(textOf(html), /No measure has a value for Borduria in these years\./);
  const some = { ...estimate, id: "other", values: { ...estimate.values, zz: [{ year: 2004, value: 1 }] } };
  const two = textOf(drawingOf(render(h(IndicatorPanels, { ...frame, title: "Two", countries: [{ key: "uy", label: "Uruguay" }, { key: "zz", label: "Borduria" }], panels: [estimate, some] }))));
  assert.equal(two.match(/No value for these years: Borduria\./g)?.length, 1);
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

test("a change is worked out from the values as held", () => {
  const { drawn, missing } = changesOf(items);
  assert.deepEqual(drawn.map(({ id, change }) => [id, change]), [["a", 0.2], ["d", 0], ["b", -0.75]]);
  assert.deepEqual(missing.map(({ id }) => id), ["c"]);
  // The World Bank's Venezuela: −1.246 to −2.203 is −0.957, although −1.25 and −2.20 are 0.95 apart.
  assert.equal(changesOf([{ id: "ve", label: "Venezuela", from: -1.246, to: -2.203 }]).drawn[0].change, -0.957);
});

test("when rounding makes the printed change and values disagree, the figure says why", () => {
  const print = (value: number) => value.toFixed(2);
  const of = (from: number, to: number) => changesOf([{ id: "x", label: "x", from, to }]).drawn[0];
  assert.equal(printsApart(of(-1.246, -2.203), print), true);
  assert.equal(printsApart(of(0.1, 0.3), print), false);
  const html = (from: number, to: number) => textOf(render(h(ChangeDumbbell, { ...changeProps, items: [{ id: "x", label: "Xanadu", from, to }] })));
  assert.match(html(-1.246, -2.203), /−0\.96 .*worked out before rounding/);
  assert.doesNotMatch(html(0.1, 0.3), /before rounding/);
  // 1,000.04% to 1,045.06% is 45.02, printed 45.0; the printed ends are 45.1 apart.
  const percent = (value: number) => formatChartValue(value, { digits: 1, unit: "%" });
  assert.equal(printsApart(of(1000.04, 1045.06), percent), true);
  assert.equal(printsApart(of(-1000, 45), percent), false);
});

test("a dumbbell runs from the earlier value to the later one, on the publisher's full scale", () => {
  const html = drawingOf(render(h(ChangeDumbbell, { ...changeProps, items: [items[1]] })));
  // 0.5 and −0.25 of −2.5 to 2.5.
  assert.deepEqual(numbers(html, /<rect class="chart-bar[^>]*? x="([\d.]+)%" width="([\d.]+)%"/g), [[45, 15]]);
  assert.match(html, /<circle class="chart-dot chart-dot--hollow" cx="60%"/);
  assert.match(html, /<circle class="chart-dot" cx="45%"/);
});

test("a dumbbell prints signed changes, says who subtracted, and names what it cannot draw", () => {
  const html = render(h(ChangeDumbbell, changeProps));
  const drawing = textOf(drawingOf(html));
  for (const words of ["+0.20", "−0.75", "Change is Civica’s subtraction of the publisher’s two values.", "Not drawn, because there is no value for 2004: Cagliostro."]) {
    assert.ok(drawing.includes(words), words);
  }
  assert.match(html, /<th scope="row">Cagliostro<\/th><td data-numeric="">No value<\/td><td data-numeric="">1\.00<\/td><td data-numeric="">Not calculated<\/td>/);
  assert.doesNotMatch(html, /success|danger|warn/);
});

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

const trajectory = (rows: { id: string; label: string; samples: { day: number; value: number | null }[] }[]) =>
  drawingOf(render(h(EventTrajectories, { ...frame, title: "After the event", event: "Vote, February 1, 2021", range: [-10, 10], band: { within: 1, label: "Within 1 of zero" }, rows })));

test("a trajectory passes through its samples, marks each of them and stops at an empty one", () => {
  const html = trajectory([{ id: "a", label: "First", samples: [{ day: 0, value: 0 }, { day: 10, value: 5 }, { day: 20, value: null }, { day: 30, value: -10 }, { day: 40, value: 0 }] }]);
  assert.deepEqual(linesOf(html), ["M0 50L25 25M75 100L100 50"]);
  assert.deepEqual(numbers(html, /<circle class="chart-dot" cx="([\d.]+)%" cy="([\d.]+)%"/g), [[0, 50], [25, 25], [100, 50], [75, 100]]);
  // No change is from 1 to −1, a tenth of the scale around zero.
  assert.match(html, /<rect x="0" width="100%" y="45%" height="10%"/);
});

test("one sample is a sample, and the event is named on the first panel that has any", () => {
  const html = trajectory([{ id: "a", label: "First", samples: [] }, { id: "b", label: "Second", samples: [{ day: 5, value: 2 }] }]);
  assert.match(textOf(html), /Second .*Vote, February 1, 2021/);
  assert.match(textOf(html), /\+2\.0/);
  assert.doesNotMatch(textOf(html), /No samples are kept for this event/);
});

test("trajectories name the event, the furthest value of each measure and the measures without samples", () => {
  const html = render(
    h(EventTrajectories, {
      ...frame,
      title: "After the event",
      event: "Vote, February 1, 2021",
      range: [-15, 10],
      band: { within: 1, label: "Within 1 of zero, below the first step" },
      rows: [
        { id: "a", label: "First", samples: [{ day: 30, value: -8.25 }, { day: -30, value: 0 }, { day: 0, value: -1 }] },
        { id: "b", label: "Second", samples: [] },
      ],
    }),
  );
  const text = textOf(drawingOf(html));
  for (const words of ["Vote, February 1, 2021", "day +30", "Within 1 of zero, below the first step", "No samples are kept for Second. That does not mean no effect."]) assert.ok(text.includes(words), words);
  assert.match(html, /<th scope="row">Day −30<\/th><td data-numeric="">0\.0<\/td><td data-numeric="">No sample<\/td>/);
});

test("with a window, the furthest value is the furthest inside it", () => {
  const samples = [{ day: -60, value: -8 }, { day: 0, value: -5 }, { day: 30, value: -6.5 }, { day: 240, value: 9 }];
  const window = { from: -30, to: 90, label: "Judged" };
  assert.deepEqual(peakOf(samples), { day: 240, value: 9 });
  assert.deepEqual(peakOf(samples, window), { day: 30, value: -6.5 });
  assert.equal(peakOf([{ day: 240, value: 9 }], window), null);
  const rows = [
    { id: "a", label: "First", samples },
    { id: "b", label: "Second", samples: samples.map(({ day, value }) => ({ day, value: day > 90 ? value : 0 })) },
    { id: "c", label: "Third", samples: samples.map(({ day }) => ({ day, value: 0 })) },
  ];
  const text = textOf(drawingOf(render(h(EventTrajectories, { ...frame, title: "After", event: "Vote", range: [-10, 10], band: { within: 1, label: "Within 1" }, window, rows }))));
  assert.match(text, /−6\.5 furthest while judged, day \+30/);
  assert.match(text, /0 on every day judged/);
  assert.match(text, /0 on every sampled day/);
  assert.doesNotMatch(text, /day \+240/);
});

/* ── Tenure ──────────────────────────────────────────────────────── */

const AS_OF = "2026-12-08";

test("time in office counts completed time, no finer than the record", () => {
  assert.equal(timeInOffice("2025-03-01", AS_OF), "1 year, 9 months");
  assert.equal(timeInOffice("2024-12-08", AS_OF), "2 years");
  assert.equal(timeInOffice("2024-12-09", AS_OF), "1 year, 11 months");
  assert.equal(timeInOffice("2026-12-01", AS_OF), "less than a month");
  assert.equal(timeInOffice("2023-06", AS_OF), "about 3 years, 6 months");
  assert.equal(timeInOffice("2025-01", AS_OF), "about 1 year, 11 months");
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

test("the country is not said twice of someone whose office names it", () => {
  const people = [
    { id: "a", name: "Ann", office: "Prime Minister of Albania", place: "Albania", start: null },
    { id: "b", name: "Ben", office: "Head of Government", place: "Zambia", start: null },
    { id: "c", name: "Cat", office: "President", place: "Chile", start: "2020-01-01" },
  ];
  const html = render(h(TenureOverview, { ...frame, title: "Time in office", people, asOf: AS_OF }));
  assert.match(textOf(html), /No start date on record Ann, Prime Minister of Albania Ben, Head of Government, Zambia/);
});

for (const [name, form] of [["timeline", TenureTimeline], ["overview", TenureOverview]] as const) {
  test(`the ${name} lists people without a start date in words, with no mark on the axis`, () => {
    const html = render(h(form, { ...frame, title: "Time in office", people, asOf: AS_OF }));
    const drawing = drawingOf(html);
    assert.match(textOf(drawing), /No start date on record Undated Person, Speaker/);
    assert.match(textOf(drawing), /Takes office later Future Person, January 15, 2027/);
    assert.doesNotMatch(drawing, /data-mark="[uf]"/);
    for (const id of ["o", "y", "n"]) assert.match(drawing, new RegExp(`data-mark="${id}"`));
    assert.match(html, /<th scope="row">Undated Person<\/th>.*?Start date not recorded.*?Not known/);
  });
}

test("the timeline draws a line from the day someone started to the day of the record", () => {
  const html = drawingOf(render(h(TenureTimeline, { ...frame, title: "Time in office", asOf: "2026-01-01", people: [{ id: "a", name: "A", start: "2016-01-01" }, { id: "b", name: "B", start: "2021-01-01" }, { id: "c", name: "C", start: 2021 }] })));
  const bars = numbers(html, /<rect class="chart-bar[^>]*? x="([\d.]+)%" width="([\d.]+)%"/g);
  // Ten years: the second started half way, and the third somewhere in the year after that.
  assert.deepEqual(bars, [[0, 100], [50.01, 49.99], [60.01, 39.99], [50.01, 10]]);
});

test("on a phone each portrait card has its own scale, in whole years", () => {
  const card = (id: string, start: string) => ({ id, name: id.toUpperCase(), start, portrait: h("i") });
  const html = drawingOf(render(h(TenureTimeline, { ...frame, title: "Time in office", asOf: "2026-12-08", people: [card("a", "2025-03-01"), card("b", "2023-07-01")] })));
  const scales = [...html.matchAll(/<div class="chart-row__scale">(.*?)<\/div><\/div>/g)].map(([, scale]) => textOf(scale).trim());
  assert.deepEqual(scales, ["2023 2024 2025 2026", "2023 2024 2025 2026"]);
  assert.match(textOf(html), /In office since March 1, 2025/);
  // Without portraits the rows are low, and one scale over them is near enough.
  assert.doesNotMatch(render(h(TenureTimeline, { ...frame, title: "Time in office", asOf: "2026-12-08", people: [{ id: "a", name: "A", start: "2025-03-01" }] })), /chart-row__scale/);
});

test("a country is not said twice after a name that has it", () => {
  const html = textOf(render(h(TenureTimeline, { ...frame, title: "Time in office", asOf: AS_OF, people: [{ id: "a", name: "A", start: 2020 }, { id: "s", name: "Felipe VI of Spain", place: "Spain", start: null }] })));
  assert.match(html, /No start date on record Felipe VI of Spain Time in office/);
});

test("the overview piles people up over the year they took office, whatever the precision", () => {
  const { piles, tallest } = pileByYear(sortHolders([...people, { id: "z", name: "Z", start: "2003-11-02" }], AS_OF).dated);
  assert.deepEqual(piles, [{ id: "o", year: 1979, row: 0 }, { id: "y", year: 2003, row: 0 }, { id: "z", year: 2003, row: 1 }, { id: "n", year: 2026, row: 0 }]);
  assert.equal(tallest, 2);
  const html = drawingOf(render(h(TenureOverview, { ...frame, title: "Time in office", people, asOf: AS_OF, named: 1 })));
  // 1979 to 2026 is 48 years, so a year is 2.08% wide.
  const at = Object.fromEntries([...html.matchAll(/<circle[^>]* cx="([\d.]+)%"[^>]*data-mark="(\w)"/g)].map(([, cx, id]) => [id, Number(cx)]));
  assert.deepEqual(at, { o: 1.04, y: 51.04, n: 98.96 });
  assert.match(textOf(html), /Old Person, 1979/);
  assert.doesNotMatch(textOf(html), /Year Person/);
});

test("the overview counts the years its title counts from, and folds a long list of undated people", () => {
  const many = Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, name: `Recent ${i}`, start: i < 3 ? "2025-01-01" : "2024-01-01" }));
  const missing = Array.from({ length: 9 }, (_, i) => ({ id: `m${i}`, name: `Missing ${i}`, start: null }));
  const html = render(h(TenureOverview, { ...frame, title: "5 of 6", people: [{ id: "o", name: "Old Person", start: "2015-05-01" }, ...many, ...missing], asOf: AS_OF, named: 1, since: 2024 }));
  const strong = [...html.matchAll(/<circle[^>]*--chart-mark:var\(--seq-4\)[^>]*data-mark="(\w+)"/g)].map(([, id]) => id);
  assert.deepEqual(strong.sort(), ["r0", "r1", "r2", "r3", "r4"]);
  assert.deepEqual([...html.matchAll(/<strong>(\d+)<\/strong>/g)].map(([, count]) => count).slice(0, 2), ["2", "3"]);
  assert.match(textOf(html), /9 more have no start date on record Missing 0 Missing 1 /);
  // Two and three dots stand at almost one height: below a wide figure only the higher year prints its count.
  assert.deepEqual([...html.matchAll(/tenure-overview__crowded"><span[^>]*><strong>(\d+)</g)].map(([, count]) => count), ["2", "2", "2"]);
  // The key says what the stronger dots are.
  assert.match(textOf(html), /Took office in 2024 or later Earlier/);
});

test("the latest years are named in every layout, and no year's name runs into another", () => {
  const labelsOf = (first: number, last: number, layout: "narrow" | "wide" | "roomy", since?: number) => yearTicks(first, last, since).filter(({ layouts }) => layouts?.includes(layout));
  const said = (first: number, last: number, layout: "narrow" | "wide" | "roomy", since?: number) => labelsOf(first, last, layout, since).map(({ label }) => label).join(" ");
  assert.equal(said(1967, 2026, "roomy"), "1970 1980 1990 2000 2010 2020 ’22 ’24 ’26");
  assert.equal(said(1967, 2026, "wide"), "1970 1980 1990 2000 2010 2020 ’26");
  assert.equal(said(1967, 2026, "narrow"), "1970 1980 1990 2000 2010 2026");
  // The year a headline counts from is named before any other.
  assert.equal(said(1967, 2026, "roomy", 2023), "1970 1980 1990 2000 2010 2020 ’23 ’26");
  assert.equal(said(1967, 2026, "wide", 2023), "1970 1980 1990 2000 2010 ’23 ’26");
  assert.equal(said(1967, 2026, "wide", 2022), "1970 1980 1990 2000 2010 ’22 ’26");
  assert.equal(said(1967, 2030, "roomy"), "1970 1980 1990 2000 2010 2020 2030");
  assert.equal(said(2024, 2026, "narrow"), "2025 ’26");
  for (const [first, last, since] of [[1967, 2026], [1967, 2026, 2023], [1952, 2027, 2022], [1999, 2031, 2030], [2015, 2026, 2021], [2023, 2024]]) {
    for (const [layout, width] of Object.entries(LAYOUT_WIDTH) as ["narrow" | "wide" | "roomy", number][]) {
      const boxes = labelsOf(first, last, layout, since).map(({ at, label, centred }) => {
        const [x, size] = [(at / 100) * width, estimateTextWidth(label)];
        // Set from the end of the axis, unless it stands over the middle of its column.
        const from = !centred && at < EDGE_TICK ? x : !centred && at > 100 - EDGE_TICK ? x - size : x - size / 2;
        return { from, to: from + size };
      });
      assert.ok(boxes.length > 0);
      boxes.slice(1).forEach((box, i) => assert.ok(box.from >= boxes[i].to, `${first} to ${last}, ${layout}`));
      const latest = labelsOf(first, last, layout, since).at(-1)!.label;
      assert.ok(String(last).endsWith(latest.replace("’", "")), `${last} is named in ${layout}`);
    }
  }
});

test("no name covers a pile, a pointer, or the edge of the plot, at the solved width or a wider one", () => {
  const callouts = Array.from({ length: 9 }, (_, i) => ({ key: `${i}`, label: `Somebody ${i}, Some Country, 19${70 + i * 3}`, at: 1 + i * 5 }));
  // Low piles, and a high one the longest names would run into.
  const piles = [...callouts.map(({ at }) => ({ at, top: 7 })), { at: 60, top: 90 }];
  for (const solved of [270, 480]) {
    for (const subject of [undefined, { key: "me", label: "Yamandú Orsi, Uruguay, 2025", at: 97 }]) {
      const { labels } = placeCallouts(callouts, solved, piles, subject);
      assert.ok(labels.length > (subject ? 1 : 0));
      if (subject) assert.ok(labels.every(({ key, bottom }) => key === "me" || bottom < labels.at(-1)!.bottom), "the subject stands over the rest");
      for (const width of [solved, solved + 90, 1150]) {
        const boxes = labels.map(({ key, at, align, label, bottom }) => {
          const x = (at / 100) * width;
          const left = align === "start" ? x + CALLOUT_GAP : x - CALLOUT_GAP - estimateTextWidth(label);
          return { key, bottom, x, left, right: left + estimateTextWidth(label) };
        });
        for (const box of boxes) {
          assert.ok(box.left >= 0 && box.right <= width, `${box.key} leaves the plot at ${width}`);
          for (const above of boxes.filter(({ bottom }) => bottom > box.bottom)) {
            assert.ok(above.x <= box.left || above.x >= box.right, `the pointer of ${above.key} strikes ${box.key} at ${width}`);
          }
          for (const { at, top } of piles) {
            const x = (at / 100) * width;
            assert.ok(x < box.left || x > box.right || top < box.bottom, `${box.key} covers a pile at ${width}`);
          }
        }
      }
    }
  }
});

test("a name that could only stand far over its dot is left out", () => {
  const callouts = [{ key: "low", label: "A, 1990", at: 5 }, { key: "high", label: "B, 2019", at: 80 }];
  const { labels } = placeCallouts(callouts, 480, [{ at: 5, top: 7 }, { at: 80, top: 7 }, { at: 90, top: 200 }]);
  assert.deepEqual(labels.map(({ key }) => key), ["low"]);
});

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
  assert.match(html, /<circle class="chart-dot" cx="55[\d.]*%" cy="0%" r="3"/, "the last value ends the line");
});

test("a sparkline is not joined across an empty year", () => {
  const points = [{ year: 2000, value: 0 }, { year: 2001, value: null }, { year: 2002, value: 100 }];
  assert.deepEqual(linesOf(render(h(Sparkline, { label: "Score", points, years: [2000, 2002], range: [0, 100], cadence: 2 }))), []);
});

test("a sparkline without values says so", () => {
  assert.match(textOf(render(h(Sparkline, { label: "Score", points: [{ year: 2010, value: null }], years: [2000, 2020], range: [0, 100] }))), /No values/);
});

test("byDirection tells a rise from a fall and says which is which, unless one country is the subject", () => {
  const figure = { title: "A finding", description: "What is drawn.", source: "Source.", dates: ["2010", "2020"] as const, scale: { range: [0, 10] as const, title: "Score" }, format: { digits: 0 }, byDirection: true };
  const items = [{ id: "up", label: "Up", from: 1, to: 5 }, { id: "down", label: "Down", from: 5, to: 1 }];
  const html = renderToStaticMarkup(h(ChangeDumbbell, { ...figure, items }));
  assert.match(html, />Rose</);
  assert.match(html, />Fell</);
  const colors = [...html.matchAll(/<circle[^>]*--chart-mark:(var\([^)]+\))/g)].map(([, color]) => color);
  assert.equal(new Set(colors).size, 2);
  const chosen = renderToStaticMarkup(h(ChangeDumbbell, { ...figure, items: [{ ...items[0], selected: true }, items[1]] }));
  assert.match(chosen, /--chart-mark:var\(--here\)/);
});
