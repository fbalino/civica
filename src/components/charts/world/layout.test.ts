import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { LAYOUT_WIDTH } from "@/lib/charts/measure";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { buildWorld, placesFile } from "./geometry/build";
import { PLANE_HEIGHT, PLANE_WIDTH, fromCentre, toPlane } from "./geometry/projection";
import {
  canvasWidth,
  fittingNames,
  hasPlace,
  isInView,
  MAP_ASPECT,
  MAP_TIERS,
  markerSize,
  pointsInView,
  smallStates,
  viewFor,
  WORLD_VIEWS,
} from "./layout";
import { nearestPoint, nextByLetter, stepFrom } from "./navigate";
import places from "./geometry/places.json";

const states = directory.rows
  .filter(({ statusType }) => statusType === "sovereign_state")
  .map(({ iso3, name }) => ({ iso3: iso3 as string, name }));
const codes = states.map(({ iso3 }) => iso3);
const svg = readFileSync(new URL("./geometry/world.svg", import.meta.url), "utf8");
const views = WORLD_VIEWS.map(({ id }) => id);

type Ring = [number, number][];
/** The shapes of the file as rings of points, the way a browser draws them. Pieces too small to see count for nothing. */
const shapesOf = (file: string): [string, Ring[]][] =>
  [...file.matchAll(/<path id="([A-Z]{3})"[^>]* d="([^"]+)"/g)].map(([, code, d]) => [
    code,
    d.split("z").filter(Boolean).map((path) => {
      const [start, steps] = path.slice(1).split("l");
      let [x, y] = start.split(" ").map(Number);
      const numbers = steps.match(/-?\d+/g)?.map(Number) ?? [];
      const ring: Ring = [[x, y]];
      for (let i = 0; i < numbers.length; i += 2) ring.push([(x += numbers[i]), (y += numbers[i + 1])]);
      return ring;
    }).filter((ring) => Math.abs(ring.reduce((sum, [ax, ay], i) => sum + ax * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * ay, 0) / 2) >= 300),
  ]);
/** Even and odd crossings, so that a hole is not land. */
const covers = (rings: readonly Ring[], x: number, y: number) =>
  rings.flatMap((ring) => ring.map(([ax, ay], i) => [ax, ay, ...ring[(i + 1) % ring.length]])).filter(([ax, ay, bx, by]) => ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax).length % 2 === 1;

test("every sovereign state has a place on the map", () => {
  assert.equal(codes.length, 194);
  assert.deepEqual(codes.filter((iso3) => !hasPlace(iso3)), []);
  // Two are too small for a shape at any size here, so a marker always stands for them.
  const shapeless = codes.filter((iso3) => !svg.includes(`id="${iso3}"`));
  assert.deepEqual(shapeless.sort(), ["NRU", "VAT"]);
  for (const [view, iso3] of [["europe", "VAT"], ["oceania", "NRU"]] as const) {
    for (const tier of MAP_TIERS) assert.ok(smallStates(view, tier, codes).some((marker) => marker.iso3 === iso3), `${iso3}, ${tier}`);
  }
});

test("the checked geometry is what the generator makes from Natural Earth", () => {
  const built = buildWorld();
  assert.equal(built.svg, svg);
  assert.equal(placesFile(built.places), readFileSync(new URL("./geometry/places.json", import.meta.url), "utf8"));
  assert.equal(placesFile(built.boxes), readFileSync(new URL("./geometry/boxes.json", import.meta.url), "utf8"));
  assert.equal(placesFile(built.outside), readFileSync(new URL("./geometry/outside.json", import.meta.url), "utf8"));
});

test("countries keep their true relative area", () => {
  const area = (iso3: string) => (places as unknown as Record<string, number[]>)[iso3][2];
  // Surveyed areas: Russia 17.10 and Brazil 8.52, Algeria 2.38 and Kazakhstan 2.72 million km².
  assert.ok(Math.abs(area("RUS") / area("BRA") - 2.0) < 0.1, String(area("RUS") / area("BRA")));
  assert.ok(Math.abs(area("DZA") / area("KAZ") - 0.87) < 0.05, String(area("DZA") / area("KAZ")));
});

test("Russia and Fiji are in one piece, on the right of the map", () => {
  const [chukotka] = toPlane(fromCentre(-172), 65);
  const [moscow] = toPlane(fromCentre(37), 55);
  const [fiji] = toPlane(fromCentre(-179.9), -17);
  const [suva] = toPlane(fromCentre(178.4), -18);
  assert.ok(chukotka > moscow);
  assert.ok(Math.abs(fiji - suva) < PLANE_WIDTH / 100);
});

test("every state can be seen and picked in the world view or in a closer one, whatever the pane", () => {
  for (const pane of [270, 480, 840, 1200]) {
    const seen = new Set(views.flatMap((view) => pointsInView(view, pane, codes).map(({ iso3 }) => iso3)));
    assert.deepEqual(codes.filter((iso3) => !seen.has(iso3)), [], `at ${pane}`);
    const height = canvasWidth("world", pane) / MAP_ASPECT;
    for (const { iso3, x, y } of pointsInView("world", pane, codes)) {
      assert.ok(x > 0 && x < canvasWidth("world", pane) && y > 0 && y < height, `${iso3} is off the map`);
    }
  }
  assert.ok(pointsInView("world", 1200, codes).length > 180, "on a wide page nearly all are in the world view");
});

test("a country is read in a view that shows it", () => {
  assert.equal(viewFor("BRA", "world", 900), "world");
  assert.equal(viewFor("NRU", "world", 900), "oceania");
  assert.equal(viewFor("VAT", "world", 900), "europe");
  assert.equal(viewFor("BRB", "world", 900), "caribbean");
  assert.equal(viewFor("FRA", "europe", 900), "europe");
  assert.equal(viewFor("KEN", "europe", 900), "africa");
  assert.equal(viewFor("CHL", "caribbean", 900), "south-america");
  for (const pane of [350, 900]) {
    for (const current of views) {
      for (const iso3 of codes) {
        const view = viewFor(iso3, current, pane);
        assert.ok(isInView(iso3, view, pane), `${iso3} from ${current} opens ${view} at ${pane}`);
      }
    }
  }
});

test("markers never overlap, stay beside their place, and never stand on another country", () => {
  const shapes = new Map(shapesOf(svg));
  for (const view of views) {
    for (const tier of MAP_TIERS) {
      const markers = smallStates(view, tier, codes);
      const points = new Map(pointsInView(view, LAYOUT_WIDTH[tier], codes).map((point) => [point.iso3, point]));
      const canvas = canvasWidth(view, LAYOUT_WIDTH[tier]);
      markers.forEach(({ iso3, dx, dy }, i) => {
        const away = Math.hypot(dx, dy);
        assert.ok(away <= markerSize(view, tier) * 1.5, `${iso3} moved ${away}px in ${view}, ${tier}`);
        const a = points.get(iso3);
        assert.ok(a, `${iso3} has a marker and cannot be picked in ${view}, ${tier}`);
        for (const other of markers.slice(i + 1)) {
          const b = points.get(other.iso3);
          assert.ok(b && Math.hypot(a.x - b.x, a.y - b.y) >= markerSize(view, tier) - 0.1, `${iso3} and ${other.iso3} overlap in ${view}, ${tier}`);
        }
        // At its own place a marker may lie within a neighbour that surrounds it, as San Marino does in Italy.
        if (away === 0) return;
        const [x, y] = [(a.x / canvas) * PLANE_WIDTH, (a.y / canvas) * PLANE_WIDTH];
        for (const [code, rings] of shapes) {
          if (code !== iso3) assert.ok(!covers(rings, x, y), `${iso3} stands on ${code} in ${view}, ${tier}`);
        }
      });
    }
  }
});

test("no marker hides the middle of a country large enough to see", () => {
  const all = Object.keys(places);
  for (const view of views) {
    for (const tier of MAP_TIERS) {
      const points = pointsInView(view, LAYOUT_WIDTH[tier], all);
      const marked = new Set(smallStates(view, tier, all).map(({ iso3 }) => iso3));
      const pixel = canvasWidth(view, LAYOUT_WIDTH[tier]) / PLANE_WIDTH;
      const large = (iso3: string) => (places as unknown as Record<string, number[]>)[iso3][2] * pixel ** 2 >= markerSize(view, tier) * 1.5;
      for (const marker of points.filter(({ iso3 }) => marked.has(iso3))) {
        for (const country of points.filter(({ iso3 }) => large(iso3))) {
          const distance = Math.hypot(marker.x - country.x, marker.y - country.y);
          assert.ok(distance > markerSize(view, tier) / 2 + 2, `${marker.iso3} covers ${country.iso3} in ${view}, ${tier}`);
        }
      }
    }
  }
});

test("the smallest states are marked in the world view; the largest are not", () => {
  const marked = smallStates("world", "roomy", codes).map(({ iso3 }) => iso3);
  for (const iso3 of ["TUV", "NRU", "VAT", "SGP", "MLT", "BRB"]) assert.ok(marked.includes(iso3), iso3);
  for (const iso3 of ["BRA", "URY", "PRT"]) assert.ok(!marked.includes(iso3), iso3);
});

test("a closer view shows its own countries, larger", () => {
  for (const [view, inside] of [["africa", ["ZAF", "TUN", "SOM"]], ["europe", ["GRC", "FIN"]], ["oceania", ["NZL", "WSM", "TON", "PLW"]], ["caribbean", ["JAM", "TTO", "BHS"]]] as const) {
    for (const pane of [270, 480, 840]) {
      assert.ok(canvasWidth(view, pane) > canvasWidth("world", pane), `${view} at ${pane}`);
      for (const iso3 of inside) assert.ok(isInView(iso3, view, pane), `${iso3} in ${view} at ${pane}`);
    }
  }
});

test("the whole world fits any pane", () => {
  for (const pane of [270, 350, 720, 1200]) assert.equal(canvasWidth("world", pane), pane);
});

test("names appear only where they fit, and more of them fit up close", () => {
  const at = (view: (typeof views)[number]) => fittingNames(view, states).filter(({ tiers }) => tiers.includes("roomy")).map(({ iso3 }) => iso3);
  assert.ok(at("world").includes("BRA"));
  assert.ok(!at("world").includes("LUX"));
  assert.ok(!at("world").includes("DEU"));
  assert.ok(at("europe").includes("DEU"));
});

test("arrow keys can reach every state on show from any start", () => {
  const points = pointsInView("world", 840, codes);
  const seen = new Set(["URY"]);
  const queue = ["URY"];
  for (let at = queue.shift(); at; at = queue.shift()) {
    for (const direction of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] as const) {
      const next = stepFrom(points, at, direction);
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  assert.deepEqual(points.filter(({ iso3 }) => !seen.has(iso3)), []);
});

test("an arrow goes the way it points, and stops at the edge", () => {
  const grid = [
    { iso3: "A", x: 0, y: 0 },
    { iso3: "B", x: 10, y: 1 },
    { iso3: "C", x: 30, y: 0 },
    { iso3: "D", x: 1, y: 10 },
  ];
  assert.equal(stepFrom(grid, "A", "ArrowRight"), "B");
  assert.equal(stepFrom(grid, "A", "ArrowDown"), "D");
  assert.equal(stepFrom(grid, "A", "ArrowLeft"), null);
});

test("a tap near a small state finds it, a tap on open sea finds nothing", () => {
  const points = [{ iso3: "TUV", x: 100, y: 100 }, { iso3: "NRU", x: 130, y: 100 }];
  assert.equal(nearestPoint(points, 110, 105, 22)?.iso3, "TUV");
  assert.equal(nearestPoint(points, 300, 100, 22), null);
});

test("typing a letter goes round the names that start with it", () => {
  const named = [{ iso3: "MLI", name: "Mali" }, { iso3: "MLT", name: "Malta" }, { iso3: "GMB", name: "The Gambia" }];
  assert.equal(nextByLetter(named, "MLI", "m")?.iso3, "MLT");
  assert.equal(nextByLetter(named, "MLT", "M")?.iso3, "MLI");
  assert.equal(nextByLetter(named, null, "g")?.iso3, "GMB");
  assert.equal(nextByLetter(named, null, "z"), null);
});

test("the plane is as tall as its aspect says", () => {
  assert.ok(Math.abs(PLANE_WIDTH / PLANE_HEIGHT - MAP_ASPECT) < 1e-4);
});
