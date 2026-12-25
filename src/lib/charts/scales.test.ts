import assert from "node:assert/strict";
import { test } from "node:test";

import { linearScale, niceTicks, timeScale } from "./scales";
import { formatChartDate, formatChartValue } from "./format";

const labels = (scale: { ticks: readonly { label: string }[] }) => scale.ticks.map((tick) => tick.label);

test("ticks land on round numbers without floating-point residue", () => {
  assert.deepEqual(niceTicks(0, 1, 5), [0, 0.2, 0.4, 0.6, 0.8, 1]);
  assert.deepEqual(niceTicks(-2.5, 2.5, 5), [-2, -1, 0, 1, 2]);
  assert.deepEqual(niceTicks(0, 37, 4), [0, 10, 20, 30]);
});

test("a publisher's range is kept exactly, and its own ends can be the ticks", () => {
  const scale = linearScale({ domain: [2, 14], ticks: [2, 8, 14] });
  assert.equal(scale(2), 0);
  assert.equal(scale(8), 50);
  assert.equal(scale(14), 100);
  assert.deepEqual(labels(scale), ["2", "8", "14"]);
});

test("a y axis grows upwards", () => {
  const scale = linearScale({ domain: [0, 100], axis: "y" });
  assert.equal(scale(0), 100);
  assert.equal(scale(75), 25);
});

test("nice widens an open-ended domain so the largest value stays inside the plot", () => {
  const scale = linearScale({ domain: [0, 212_000_000], nice: true, ticks: 5 });
  assert.deepEqual(scale.domain, [0, 250_000_000]);
  assert.deepEqual(labels(scale), ["0", "50M", "100M", "150M", "200M", "250M"]);
});

test("tick labels share one number of decimals and a true minus sign", () => {
  assert.deepEqual(labels(linearScale({ domain: [-0.5, 0.5], ticks: [-0.5, 0, 0.25] })), ["−0.50", "0.00", "0.25"]);
});

test("shortened tick labels are exact, so no two ticks share one", () => {
  assert.deepEqual(labels(linearScale({ domain: [0, 1_200_000], nice: true, ticks: 5 })), ["0", "250K", "500K", "750K", "1M", "1.25M"]);
  assert.deepEqual(labels(linearScale({ domain: [1_050_000, 1_200_000], ticks: 4 })), ["1.05M", "1.1M", "1.15M", "1.2M"]);
  assert.deepEqual(labels(linearScale({ domain: [0, 80_000], ticks: 4 })), ["0", "20K", "40K", "60K", "80K"]);
});

test("positions are rounded to two decimals", () => {
  assert.equal(linearScale({ domain: [0, 3] })(1), 33.33);
});

test("a missing value cannot be given a position", () => {
  assert.throws(() => linearScale({ domain: [0, 1] })(Number.NaN), /no position/);
  assert.throws(() => linearScale({ domain: [1, 1] }), /two different/);
});

test("years sit at equal calendar distance and are labelled as years", () => {
  const scale = timeScale({ domain: [1996, 2024] });
  assert.equal(scale(1996), 0);
  assert.equal(scale(2024), 100);
  assert.deepEqual(labels(scale), ["2000", "2005", "2010", "2015", "2020"]);
});

test("a century of years gets few ticks", () => {
  assert.deepEqual(labels(timeScale({ domain: [1900, 2024] })), ["1900", "1925", "1950", "1975", "2000"]);
});

test("a short period is labelled by month", () => {
  assert.deepEqual(labels(timeScale({ domain: ["2026-08", "2027-02"] })), [
    "Aug 2026", "Sep 2026", "Oct 2026", "Nov 2026", "Dec 2026", "Jan 2027", "Feb 2027",
  ]);
});

test("a month is a stretch of time and a day is a day", () => {
  const scale = timeScale({ domain: ["2026-01-01", "2026-12-31"] });
  const june = scale.span("2026-06");
  assert.equal(june.precision, "month");
  assert.ok(june.to - june.from > 8 && june.to - june.from < 8.5);
  assert.ok(scale.span("2026-06-09").to - scale.span("2026-06-09").from < 0.3);
  assert.equal(scale.span("2026").precision, "year");
});

test("impossible dates are refused, and early years are not moved to the 1900s", () => {
  assert.throws(() => timeScale({ domain: ["2026-02-30", "2027"] }), /real date/);
  assert.throws(() => timeScale({ domain: ["soon", "2027"] }), /Not a chart date/);
  assert.equal(formatChartDate("0044-03-15"), "March 15, 44");
});

test("dates are never printed more precisely than they were recorded", () => {
  assert.equal(formatChartDate(2026), "2026");
  assert.equal(formatChartDate("2026-08"), "August 2026");
  assert.equal(formatChartDate("2026-08-13"), "August 13, 2026");
});

test("values print with a unit, a sign and grouped digits", () => {
  assert.equal(formatChartValue(45418096), "45,418,096");
  assert.equal(formatChartValue(45418096, { compact: true }), "45.4M");
  assert.equal(formatChartValue(-0.214, { digits: 2, signed: true }), "−0.21");
  assert.equal(formatChartValue(3.1, { signed: true }), "+3.1");
  assert.equal(formatChartValue(1991, { year: true }), "1991");
  assert.equal(formatChartValue(48.48, { digits: 1, unit: "%" }), "48.5%");
  assert.equal(formatChartValue(78.8, { unit: "years" }), "78.8 years");
});
