import assert from "node:assert/strict";
import test from "node:test";

import directory from "@/lib/jurisdictions/directory.generated.json";
import { blockOf, regionOf, rowsFor, TILE_CODES, TILE_COLUMNS, TILE_REGIONS, tilePlace } from "./tiles";

test("every sovereign state has one tile, and nothing else has", () => {
  const states = directory.rows.filter(({ statusType }) => statusType === "sovereign_state").map(({ iso3 }) => iso3 ?? "");
  assert.deepEqual([...TILE_CODES].sort(), states.sort());
  assert.equal(new Set(TILE_CODES).size, TILE_CODES.length);
});

test("no two tiles share a square", () => {
  const squares = TILE_CODES.map((iso3) => {
    const place = tilePlace(iso3);
    return `${place?.row}/${place?.column}`;
  });
  assert.equal(new Set(squares).size, squares.length);
});

test("a block starts at its first column and is as wide as its tiles", () => {
  assert.deepEqual(blockOf(["AUS", "NZL"]), { left: 25, top: 14, columns: 2 });
  assert.deepEqual(blockOf([]), { left: 1, top: 1, columns: TILE_COLUMNS });
});

test("every state is in one region block", () => {
  const listed = TILE_REGIONS.flatMap(({ codes }) => codes);
  assert.deepEqual([...listed].sort(), [...TILE_CODES].sort());
  assert.equal(regionOf("URY"), "americas");
  assert.equal(regionOf("ATA"), undefined);
});

test("no heading is left at the foot of a column", () => {
  // Three rows would put the second heading last in the first column.
  const headings = [true, false, true, false, false, false];
  const rows = rowsFor(headings, 2);
  assert.ok(!headings.some((heading, i) => heading && i % rows === rows - 1));
});
