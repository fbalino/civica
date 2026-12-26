import "./ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";

import { allPlaces } from "./layout";
import { drawnLand, locatorOf, reachOf } from "./locator";

test("every country the map draws is whole in its picture, clear of the edges that fade", () => {
  for (const iso3 of allPlaces) {
    const locator = locatorOf(iso3);
    assert.ok(locator, iso3);
    const { frame, mark, around, runsOn } = locator;
    const edge = runsOn ? 0.1 : 0;
    const [across, down] = [frame.width * edge, frame.height * edge];
    const { x, y, width, height } = reachOf(iso3);
    const inside = x >= frame.x + across && y >= frame.y + down && x + width <= frame.x + frame.width - across && y + height <= frame.y + frame.height - down;
    assert.ok(inside, `${iso3} is cut on the map of ${locator.region}`);
    assert.ok(!around.includes(iso3), iso3);
    if (mark) {
      const ring = frame.width / 25;
      assert.ok(mark.x - ring >= frame.x && mark.x + ring <= frame.x + frame.width && mark.y - ring >= frame.y && mark.y + ring <= frame.y + frame.height, `${iso3} has a cut ring`);
    }
  }
});

test("a country is shown on its own continent", () => {
  const regions = { TUR: "West Asia", ISL: "Europe", MAR: "Africa", TUN: "Africa", USA: "North America", GTM: "Central America and the Caribbean", FRA: "Europe", KAZ: "Asia", FJI: "Oceania" };
  for (const [iso3, region] of Object.entries(regions)) assert.equal(locatorOf(iso3)?.region, region, iso3);
});

test("a continent with sea around it is drawn without its neighbours", () => {
  const around = locatorOf("URY")!.around;
  assert.ok(around.includes("COL") && !around.includes("PAN"));
  assert.ok(!locatorOf("EGY")!.around.includes("ISR"));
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

test("the frame of a country holds nearly all its land, and where it does not the share left out is known", () => {
  const cut = allPlaces.filter((iso3) => drawnLand(iso3).leftOut > 0).map((iso3) => [iso3, Math.round(drawnLand(iso3).leftOut * 100)]);
  // Of the larger states only France loses a part a reader would miss: French Guiana.
  assert.deepEqual(cut.filter(([iso3]) => drawnLand(iso3 as string).area >= 10_000), [["ECU", 3], ["FRA", 14], ["PRT", 3], ["SLB", 3]]);
  // Surveyed areas of land and water: Germany 357,022, Uruguay 176,215, and France without its overseas regions 551,500 km².
  for (const [iso3, area] of [["DEU", 357_022], ["URY", 176_215], ["FRA", 551_500]] as const) assert.ok(Math.abs(drawnLand(iso3).area / area - 1) < 0.03, `${iso3}: ${drawnLand(iso3).area}`);
});
