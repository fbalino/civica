import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import detailed from "world-atlas/countries-10m.json";
import standard from "world-atlas/countries-50m.json";

import { geomToPath, ISO_NUMERIC_TO_ALPHA3 } from "@/components/atlas/map-geom";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { fromCentre, PLANE_HEIGHT, PLANE_WIDTH, toPlane, unproject } from "./projection";

/**
 * Makes the checked files the world charts read: `world.svg`, the shapes,
 * `places.json`, one anchor per country, `boxes.json`, how far each reaches, and
 * `outside.json`, how much of a country lies beyond that. Runs only from
 * `generate.ts` and the test; nothing here reaches a page.
 */

/** Sovereign states and entities the Atlas's numeric table does not list. */
const ALSO_ALPHA3: Record<string, string> = {
  "031": "AZE", "112": "BLR", "132": "CPV", "158": "TWN", "212": "DMA", "336": "VAT", "438": "LIE", "492": "MCO", "548": "VUT",
  "583": "FSM", "584": "MHL", "585": "PLW", "624": "GNB", "659": "KNA", "662": "LCA", "670": "VCT", "674": "SMR", "678": "STP",
  "690": "SYC", "798": "TUV", "882": "WSM",
};
/** Natural Earth gives this one no numeric code. */
const BY_NAME: Record<string, string> = { Kosovo: "XKS" };

/** Kiribati's largest atoll lies an ocean away from its capital, on the far edge of the map. */
const PLACED_AT: Record<string, [lon: number, lat: number]> = { KIR: [173, 1.4] };

const KNOWN = new Set(directory.rows.flatMap(({ iso3 }) => iso3 ?? []));

type Point = [number, number];
interface CountryShape { id?: string; properties: { name: string }; geometry: { type: string; coordinates: never } }

/** Farthest-point simplification of one arc; its two ends always stay, so borders still meet. */
function simplify(points: Point[], tolerance: number): Point[] {
  const plane = points.map(([lon, lat]) => toPlane(lon, lat));
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const spans: Point[] = [[0, points.length - 1]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [from, to] = span;
    const [ax, ay] = plane[from];
    const [dx, dy] = [plane[to][0] - ax, plane[to][1] - ay];
    const length2 = dx * dx + dy * dy;
    let far = 0;
    let index = -1;
    for (let i = from + 1; i < to; i += 1) {
      const [px, py] = [plane[i][0] - ax, plane[i][1] - ay];
      const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / length2));
      const distance = Math.hypot(px - t * dx, py - t * dy);
      if (distance > far) [far, index] = [distance, i];
    }
    if (far > tolerance) {
      keep[index] = 1;
      spans.push([from, index], [index, to]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Country features with longitudes counted from the map's centre, simplified arc by arc. */
function shapes(source: unknown, tolerance: number): CountryShape[] {
  const { transform, ...topology } = source as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  const [sx, sy] = transform?.scale ?? [1, 1];
  const [tx, ty] = transform?.translate ?? [0, 0];
  const arcs = topology.arcs.map((arc) => {
    let [x, y] = [0, 0];
    const points = arc.map(([dx, dy]): Point => {
      x += dx;
      y += dy;
      return [x * sx + tx, y * sy + ty];
    });
    // Unwrapped, so an arc that crosses the edge of the map stays continuous.
    let turn = 0;
    const turned = points.map(([lon, lat], i): Point => {
      const at = fromCentre(lon);
      if (i > 0) {
        const step = at - fromCentre(points[i - 1][0]);
        if (step > 180) turn -= 360;
        if (step < -180) turn += 360;
      }
      return [at + turn, lat];
    });
    return simplify(turned, tolerance);
  });
  const flat = { ...topology, arcs } as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  return feature(flat, flat.objects.countries).features as unknown as CountryShape[];
}

/** The rings of a shape on the plane. `geomToPath` does the cutting at the edge of the map. */
function rings(shape: CountryShape): Point[][] {
  return geomToPath(shape.geometry)
    .split("Z")
    .filter(Boolean)
    .map((ring) => {
      const points: Point[] = [];
      for (const pair of ring.slice(1).split("L")) {
        const [x, y] = pair.split(",").map(Number);
        const next = toPlane(...unproject(x, y));
        const last = points.at(-1);
        if (!last || last[0] !== next[0] || last[1] !== next[1]) points.push(next);
      }
      return points;
    });
}

const signedArea = (ring: Point[]) =>
  ring.reduce((sum, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length];
    return sum + x * ny - nx * y;
  }, 0) / 2;

function inside(ring: Point[], x: number, y: number): boolean {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) result = !result;
  }
  return result;
}

type Box = [left: number, top: number, right: number, bottom: number];

const boxOf = (ring: Point[]): Box => {
  const [xs, ys] = [ring.map(([x]) => x), ring.map(([, y]) => y)];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const around = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const gap = (a: Box, b: Box) => Math.max(0, a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]);

/**
 * The box a reader would call the country: its largest piece and every real
 * piece near it. Alaska belongs to the United States here; French Guiana, an
 * ocean away from France, does not.
 */
function mainBox(sized: readonly { ring: Point[]; area: number }[]): Box {
  let box = boxOf(sized[0].ring);
  const reach = Math.max(box[2] - box[0], box[3] - box[1]);
  let rest = sized.slice(1).filter(({ area }) => area >= sized[0].area / 400).map(({ ring }) => boxOf(ring));
  for (let near = rest; near.length > 0; ) {
    near = rest.filter((piece) => gap(box, piece) <= reach);
    rest = rest.filter((piece) => !near.includes(piece));
    box = near.reduce(around, box);
  }
  return box;
}

/** From a point to the nearest border of a country. 0 inside it. */
function distanceTo(shape: Point[][], x: number, y: number): number {
  if (shape.filter((ring) => inside(ring, x, y)).length % 2 === 1) return 0;
  let nearest = Infinity;
  for (const ring of shape) {
    for (let i = 0; i < ring.length; i += 1) {
      const [ax, ay] = [ring[i][0] - x, ring[i][1] - y];
      const next = ring[(i + 1) % ring.length];
      const [dx, dy] = [next[0] - x - ax, next[1] - y - ay];
      const length2 = dx * dx + dy * dy;
      const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length2));
      nearest = Math.min(nearest, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return nearest;
}

/** A name is about this many times wider than it is tall. */
const LABEL_SHAPE = 3.5;

/** Where a name sits best: the centre and width of the widest name-shaped box inside a ring. */
function labelBox(ring: Point[]): { at: Point; width: number } {
  const xs = ring.map(([x]) => x);
  const ys = ring.map(([, y]) => y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  /** Half width of the largest box around a point. An edge blocks it where the edge comes closest. */
  const reach = (cx: number, cy: number): number => {
    let half = Infinity;
    for (let i = 0; i < ring.length; i += 1) {
      const [ax, ay] = [ring[i][0] - cx, (ring[i][1] - cy) * LABEL_SHAPE];
      const next = ring[(i + 1) % ring.length];
      const [dx, dy] = [next[0] - cx - ax, (next[1] - cy) * LABEL_SHAPE - ay];
      // max(|x|, |y|) along the edge is smallest at an end or where two of its lines cross.
      for (const t of [0, 1, -ax / dx, -ay / dy, (ay - ax) / (dx - dy), (-ay - ax) / (dx + dy)]) {
        if (t >= 0 && t <= 1) half = Math.min(half, Math.max(Math.abs(ax + t * dx), Math.abs(ay + t * dy)));
      }
    }
    return half;
  };
  let best = { at: [Math.round((left + right) / 2), Math.round((top + bottom) / 2)] as Point, half: 0 };
  let step = Math.max(right - left, bottom - top) / 24;
  let window: [number, number, number, number] = [left, right, top, bottom];
  for (let round = 0; round < 4 && step >= 1; round += 1, step /= 5) {
    for (let x = window[0]; x <= window[1]; x += step) {
      for (let y = window[2]; y <= window[3]; y += step) {
        if (!inside(ring, x, y)) continue;
        const half = reach(x, y);
        if (half > best.half) best = { at: [Math.round(x), Math.round(y)], half };
      }
    }
    window = [best.at[0] - step, best.at[0] + step, best.at[1] - step, best.at[1] + step];
  }
  return { at: best.at, width: Math.floor(best.half * 2) };
}

function pathOf(shape: Point[][]): string {
  return shape
    .map((ring) => {
      let [x, y] = ring[0];
      let d = `M${x} ${y}l`;
      ring.slice(1).forEach(([nx, ny], i) => {
        const [dx, dy] = [nx - x, ny - y];
        d += `${i > 0 && dx >= 0 ? " " : ""}${dx}${dy >= 0 ? " " : ""}${dy}`;
        [x, y] = [nx, ny];
      });
      return `${d}z`;
    })
    .join("");
}

function graticule(): string {
  const line = (points: Point[]) => `M${points.map(([x, y]) => `${x} ${y}`).join("L")}`;
  const parallels = [-30, 0, 30, 60].map((lat) => line([toPlane(-180, lat), toPlane(180, lat)]));
  const meridians = [-120, -60, 0, 60, 120].map((lon) =>
    line(Array.from({ length: 36 }, (_, i) => toPlane(lon, -56 + i * 4))),
  );
  return [...parallels, ...meridians].join("");
}

/**
 * Border detail to keep, in plane units, and the smallest island to draw, in
 * square ones. In the closest view a pixel is about three units.
 */
const TOLERANCE = 2;
const SPECK = 30;
/** A piece of land from this size, about 5,000 km², is seen in most views: nobody else's marker may stand there. */
const SEEN = 300;

/** A share of a country this small is no part a reader would miss. */
const SLIVER = 0.005;
const areaOf = (pieces: readonly { area: number }[]) => pieces.reduce((sum, { area }) => sum + area, 0);

/** `clear` is how far a point can move from there before it stands on another country's land. */
type Place = [x: number, y: number, area: number, label: number, clear: number];

export function buildWorld(): {
  svg: string;
  places: Record<string, Place>;
  boxes: Record<string, Box>;
  outside: Record<string, number>;
} {
  const alpha3 = (shape: CountryShape) => {
    const number = String(shape.id ?? "").padStart(3, "0");
    const code = BY_NAME[shape.properties.name] ?? ALSO_ALPHA3[number] ?? ISO_NUMERIC_TO_ALPHA3[number]?.toUpperCase();
    return code && KNOWN.has(code) ? code : null;
  };
  const drawn = shapes(standard, TOLERANCE).filter(({ properties }) => properties.name !== "Antarctica");
  const present = new Set(drawn.map(alpha3));
  const missing = [...KNOWN].filter((code) => !present.has(code));
  // A few states are in the finer file only.
  const extra = shapes(detailed, 0).filter((shape) => missing.includes(alpha3(shape) ?? ""));

  const byCode = new Map<string, Point[][]>();
  const other: Point[][] = [];
  for (const shape of [...drawn, ...extra]) {
    const code = alpha3(shape);
    const all = rings(shape);
    if (code) byCode.set(code, [...(byCode.get(code) ?? []), ...all]);
    else other.push(...all);
  }

  const lost = [...KNOWN].filter((code) => !byCode.has(code));
  if (lost.length > 0) throw new Error(`No geometry for ${lost.join(", ")}`);

  const places: Record<string, Place> = {};
  const boxes: Record<string, Box> = {};
  const outside: Record<string, number> = {};
  const paths: string[] = [];
  for (const [code, all] of [...byCode].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const sized = all.map((ring) => ({ ring, area: Math.abs(signedArea(ring)) })).sort((a, b) => b.area - a.area);
    const { at: centre, width } = labelBox(sized[0].ring);
    const at = PLACED_AT[code] ? toPlane(fromCentre(PLACED_AT[code][0]), PLACED_AT[code][1]) : centre;
    places[code] = [at[0], at[1], Math.round(Math.abs(all.reduce((sum, ring) => sum + signedArea(ring), 0))), width, 0];
    boxes[code] = PLACED_AT[code] ? [at[0], at[1], at[0], at[1]] : mainBox(sized);
    const beyond = PLACED_AT[code] ? 0 : areaOf(sized.filter(({ ring }) => gap(boxOf(ring), boxes[code]) > 0)) / areaOf(sized);
    if (beyond >= SLIVER) outside[code] = Math.round(beyond * 1000) / 1000;
    const kept = sized.filter(({ ring, area }, i) => ring.length > 2 && (i === 0 || area >= SPECK)).map(({ ring }) => ring);
    if (kept.length > 0) paths.push(`<path id="${code}" vector-effect="non-scaling-stroke" d="${pathOf(kept)}"/>`);
  }
  const land = new Map([...byCode].map(([code, all]) => [code, all.filter((ring) => Math.abs(signedArea(ring)) >= SEEN)]));
  for (const [code, place] of Object.entries(places)) {
    place[4] = Math.floor(Math.min(...[...land].filter(([other]) => other !== code).map(([, all]) => distanceTo(all, place[0], place[1]))));
  }
  const quiet = other.filter((ring) => ring.length > 2 && Math.abs(signedArea(ring)) >= SPECK);
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PLANE_WIDTH}" height="${PLANE_HEIGHT}" viewBox="0 0 ${PLANE_WIDTH} ${PLANE_HEIGHT}">`,
    `<!-- Natural Earth 1:50m, public domain, through world-atlas. Made by geometry/generate.ts. -->`,
    `<path id="graticule" vector-effect="non-scaling-stroke" d="${graticule()}"/>`,
    `<path id="other" vector-effect="non-scaling-stroke" d="${pathOf(quiet)}"/>`,
    ...paths,
    "</svg>\n",
  ].join("\n");
  return { svg, places, boxes, outside };
}

/** One place per line, so a change to one country reads as one line. */
export const placesFile = (places: Record<string, number | readonly number[]>): string =>
  `{\n${Object.entries(places).map(([code, place]) => `  "${code}": ${JSON.stringify(place)}`).join(",\n")}\n}\n`;
