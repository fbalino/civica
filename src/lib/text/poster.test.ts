import assert from "node:assert/strict";
import { test } from "node:test";

import { headlineEms, posterEdge, posterLines } from "./poster";

test("a one-word name takes one line, and a longer word measures wider", () => {
  assert.deepEqual(posterLines("Uruguay").lines, ["Uruguay"]);
  assert.ok(posterLines("Liechtenstein").ems > posterLines("Uruguay").ems);
});

test("a long name breaks where it can be set largest, and loses no word", () => {
  assert.deepEqual(posterLines("Bosnia and Herzegovina").lines, ["Bosnia and", "Herzegovina"]);
  // Two words that would fit on one line stand larger on two.
  assert.deepEqual(posterLines("Saudi Arabia").lines, ["Saudi", "Arabia"]);
  assert.deepEqual(posterLines("Saint Vincent and the Grenadines").lines, ["Saint Vincent and", "the Grenadines"]);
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

test("each first letter moves out by its own bearing: a stem by more than a J or a slanted letter, an accent by nothing", () => {
  assert.equal(posterEdge("Uruguay"), 0.054);
  assert.equal(posterEdge("Japan"), 0.022);
  assert.equal(posterEdge("Vietnam"), 0.019);
  assert.ok(posterEdge("Germany") > 0.034 * 1.04, "a curve goes a little past the line");
  assert.equal(posterEdge("Émile"), posterEdge("Emile"));
});
