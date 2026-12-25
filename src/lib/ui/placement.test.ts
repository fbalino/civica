import assert from "node:assert/strict";
import test from "node:test";

import { placeFloating, type Box, type PlacementRequest } from "./placement";

const WINDOW: Box = { left: 8, top: 8, right: 992, bottom: 692 };
const at = (left: number, top: number, width = 40, height = 20): Box => ({ left, top, right: left + width, bottom: top + height });
const place = (request: Partial<PlacementRequest>) =>
  placeFloating({
    anchor: at(400, 300),
    size: { width: 300, height: 200 },
    bounds: WINDOW,
    sides: ["below", "above", "right", "left"],
    align: "start",
    ...request,
  });

test("takes the first listed side where all of it fits", () => {
  assert.deepEqual([place({}).side, place({}).top], ["below", 328]);
  assert.equal(place({ sides: ["above", "below"] }).side, "above");
  assert.equal(place({ sides: ["above", "below"] }).top, 300 - 8 - 200);
});

test("moves above when it would run past the bottom, and beside when neither fits", () => {
  assert.equal(place({ anchor: at(400, 600) }).side, "above");
  const beside = place({ size: { width: 300, height: 500 } });
  assert.equal(beside.side, "right");
  assert.equal(beside.left, 448);
  assert.ok(beside.top + 500 <= WINDOW.bottom);
  assert.equal(place({ anchor: at(900, 300), size: { width: 300, height: 500 } }).side, "left");
});

test("stays inside the window sideways and keeps pointing at its anchor", () => {
  const right = place({ anchor: at(950, 100) });
  assert.equal(right.left, 992 - 300);
  assert.equal(right.originX, 970 - 692);
  assert.equal(place({ anchor: at(0, 100), align: "center" }).left, 8);
  assert.equal(place({ align: "center" }).left, 420 - 150);
});

test("when nothing fits it takes the roomier side and says how much room there is", () => {
  const cut = place({ anchor: at(400, 200), size: { width: 900, height: 2000 } });
  assert.deepEqual([cut.side, cut.room], ["below", 692 - 220 - 8]);
  const high = place({ anchor: at(400, 500), size: { width: 900, height: 2000 } });
  assert.deepEqual([high.side, high.room, high.top], ["above", 484, 8]);
});

test("a docked strip counts as the top edge", () => {
  const anchor = at(400, 250);
  const size = { width: 300, height: 230 };
  assert.equal(place({ anchor, size, sides: ["above", "below"] }).side, "above");
  assert.equal(place({ anchor, size, sides: ["above", "below"], bounds: { ...WINDOW, top: 60 } }).side, "below");
});

test("a surface beside its anchor stays there when it grows past the window", () => {
  const grown = { size: { width: 300, height: 2000 } };
  assert.equal(place({ ...grown, current: "right" }).side, "right");
  assert.equal(place({ ...grown, current: "right" }).room, WINDOW.bottom - WINDOW.top);
  // Not when there is no room beside it any more, and never when it can be shown whole.
  assert.notEqual(place({ ...grown, anchor: at(900, 300), current: "right" }).side, "right");
  assert.equal(place({ current: "right" }).side, "below");
});
