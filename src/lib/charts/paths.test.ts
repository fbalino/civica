import assert from "node:assert/strict";
import { test } from "node:test";

import { bandPath, linePath } from "./paths";

interface Row { year: number; value: number | null }
const xScale = (year: number) => (year - 2000) * 10;
const yScale = (value: number) => 100 - value;
const draw = (rows: Row[], maxStep = 1) =>
  linePath(rows, { x: (row) => row.year, y: (row) => row.value, xScale, yScale, maxStep });

test("a missing value breaks the line instead of being bridged", () => {
  const line = draw([
    { year: 2000, value: 10 }, { year: 2001, value: 20 }, { year: 2002, value: null },
    { year: 2003, value: 30 }, { year: 2004, value: 40 },
  ]);
  assert.equal(line.d, "M0 90L10 80M30 70L40 60");
});

test("a year with no row at all breaks the line too", () => {
  assert.equal(draw([{ year: 2000, value: 10 }, { year: 2001, value: 10 }, { year: 2005, value: 10 }, { year: 2006, value: 10 }]).d,
    "M0 90L10 90M50 90L60 90");
});

test("a two-yearly series is continuous at its own cadence", () => {
  assert.equal(draw([{ year: 2000, value: 0 }, { year: 2002, value: 0 }], 2).d, "M0 100L20 100");
});

test("a value with no neighbour is reported so it can be drawn as a dot", () => {
  const line = draw([{ year: 2000, value: 10 }, { year: 2005, value: 0 }, { year: 2006, value: 0 }]);
  assert.deepEqual(line.points.map((point) => [point.row.year, point.alone]), [[2000, true], [2005, false], [2006, false]]);
  assert.equal(line.d, "M50 100L60 100");
});

test("zero is a value", () => {
  assert.equal(draw([{ year: 2000, value: 0 }, { year: 2001, value: 0 }]).d, "M0 100L10 100");
});

test("rows may arrive unsorted and are not reordered in place", () => {
  const rows = [{ year: 2001, value: 0 }, { year: 2000, value: 0 }];
  assert.equal(draw(rows).d, "M0 100L10 100");
  assert.equal(rows[0].year, 2001);
});

test("an interval band breaks at the same gaps and is closed", () => {
  const d = bandPath(
    [{ year: 2000, lo: 10, hi: 30 }, { year: 2001, lo: 20, hi: 40 }, { year: 2002, lo: null, hi: null }],
    { x: (row) => row.year, low: (row) => row.lo, high: (row) => row.hi, xScale, yScale, maxStep: 1 },
  );
  assert.equal(d, "M0 70L10 60L10 80L0 90Z");
});
