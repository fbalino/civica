import assert from "node:assert/strict";
import { test } from "node:test";

import { headlineEms, posterLines } from "./poster";

test("a one-word name takes one line, and a longer word measures wider", () => {
  assert.deepEqual(posterLines("Uruguay").lines, ["Uruguay"]);
  assert.ok(posterLines("Liechtenstein").ems > posterLines("Uruguay").ems);
});

test("a long name breaks where it can be set largest, and loses no word", () => {
  assert.deepEqual(posterLines("Bosnia and Herzegovina").lines, ["Bosnia and", "Herzegovina"]);
  for (const name of ["Saint Vincent and the Grenadines", "São Tomé and Príncipe", "Papua New Guinea"]) {
    const { lines, ems } = posterLines(name);
    assert.equal(lines.join(" "), name);
    assert.ok(lines.length <= 4);
    assert.ok(ems + 0.006 >= Math.max(...lines.map(headlineEms)), name);
  }
});

test("an accent adds no width, and a letter the face lacks still takes room", () => {
  assert.equal(headlineEms("Côte"), headlineEms("Cote"));
  assert.ok(headlineEms("日本") > 1);
});
