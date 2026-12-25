import "./ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";

import { allPlaces, placeOf } from "./layout";
import { locatorOf } from "./locator";

test("every country the map draws is inside its own picture", () => {
  for (const iso3 of allPlaces) {
    const locator = locatorOf(iso3);
    assert.ok(locator, iso3);
    const { frame, mark, around } = locator;
    const at = placeOf(iso3);
    assert.ok(at.x >= frame.x && at.x <= frame.x + frame.width && at.y >= frame.y && at.y <= frame.y + frame.height, iso3);
    assert.ok(!around.includes(iso3), iso3);
    if (mark) assert.ok(mark.x - frame.width / 25 >= frame.x && mark.y + frame.width / 25 <= frame.y + frame.height, `${iso3} has a cut ring`);
  }
});

test("a small state is ringed and a large one is not", () => {
  assert.ok(locatorOf("MLT")?.mark);
  assert.equal(locatorOf("BRA")?.mark, null);
  assert.equal(locatorOf("URY")?.region, "South America");
  assert.equal(locatorOf("RUS")?.region, "the world");
});

test("a place the map does not draw has no picture", () => {
  assert.equal(locatorOf("ATA"), null);
});
