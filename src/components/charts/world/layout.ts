import { estimateTextWidth, LAYOUT_WIDTH, round2 } from "@/lib/charts/measure";
import places from "./geometry/places.json";
import { fromCentre, PLANE_HEIGHT, PLANE_WIDTH, toPlane } from "./geometry/projection";
import { regionOf } from "./tiles";

/**
 * Where things go on a world map, worked out without a browser.
 *
 * The CANVAS is the whole map. A view makes it wider than the pane it is seen
 * through and slides it, so shapes keep one set of coordinates while borders,
 * names and markers keep their pixel size. Views are sized in world.css with
 * the same arithmetic as `canvasWidth`.
 */

const PLACES: Record<string, readonly number[]> = places;

export const hasPlace = (iso3: string): boolean => iso3 in PLACES;
export const allPlaces: readonly string[] = Object.keys(PLACES);

/** The middle of a country and its size, in the map's own units. */
export const placeOf = (iso3: string): { x: number; y: number; area: number } => {
  const [x, y, area] = PLACES[iso3];
  return { x, y, area };
};

/** A closer view is framed as if the pane were at least this wide, so that a phone gets a tall one. */
export const CLOSE_MIN_WIDTH = 720;
export const MAP_ASPECT = Math.round((PLANE_WIDTH / PLANE_HEIGHT) * 1e4) / 1e4;

interface Extent { x: number; y: number; width: number; height: number }

/** The part of the plane that holds a stretch of the globe, in degrees. Goes east from `west`. */
export function extent(west: number, south: number, east: number, north: number): Extent {
  const from = fromCentre(west);
  const points = Array.from({ length: 11 }, (_, i) => i / 10).flatMap((t) => {
    const lat = south + t * (north - south);
    return [toPlane(from, lat), toPlane(from + (east - west), lat)];
  });
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

const WHOLE: Extent = { x: 0, y: 0, width: PLANE_WIDTH, height: PLANE_HEIGHT };

export const WORLD_VIEWS = [
  { id: "world", label: "World", extent: WHOLE },
  { id: "africa", label: "Africa", extent: extent(-19, -36, 53, 38) },
  { id: "asia", label: "Asia", extent: extent(33, -11, 146, 55) },
  { id: "europe", label: "Europe", extent: extent(-12, 35, 42, 71) },
  { id: "north-america", label: "North America", extent: extent(-128, 7, -58, 62) },
  { id: "caribbean", label: "Caribbean", extent: extent(-86, 9.6, -58, 25.8) },
  { id: "south-america", label: "South America", extent: extent(-82, -55, -34, 13) },
  { id: "oceania", label: "Oceania", extent: extent(116, -47, 192, 12) },
] as const;

export type WorldView = (typeof WORLD_VIEWS)[number]["id"];

const extentOf = (view: WorldView): Extent => (WORLD_VIEWS.find(({ id }) => id === view) ?? WORLD_VIEWS[0]).extent;

/** What world.css needs to frame a view. */
export function viewFrame(view: WorldView) {
  const { x, y, width, height } = extentOf(view);
  return {
    /** Canvas width that fills a pane's width, as a multiple of it. */
    fitWidth: round2(PLANE_WIDTH / width),
    /** Canvas width that fills a pane's height, as a multiple of it. */
    fitHeight: round2(PLANE_WIDTH / height),
    /** Middle of the view, as shares of the canvas. */
    centreX: Math.round(((x + width / 2) / PLANE_WIDTH) * 1e4) / 1e4,
    centreY: Math.round(((y + height / 2) / PLANE_HEIGHT) * 1e4) / 1e4,
  };
}

const paneHeight = (pane: number) => Math.max(CLOSE_MIN_WIDTH, pane) / MAP_ASPECT;

/** Width of the whole map, in pixels, when `view` is seen through a pane this wide. */
export function canvasWidth(view: WorldView, pane: number): number {
  if (view === "world") return pane;
  const { fitWidth, fitHeight } = viewFrame(view);
  return Math.min(fitWidth * pane, fitHeight * paneHeight(pane));
}

export type MapTier = keyof typeof LAYOUT_WIDTH;
export const MAP_TIERS = Object.keys(LAYOUT_WIDTH) as readonly MapTier[];
export const tierOf = (pane: number): MapTier =>
  pane >= LAYOUT_WIDTH.roomy ? "roomy" : pane >= LAYOUT_WIDTH.wide ? "wide" : "narrow";

/** Position on the canvas, in per cent. */
export const canvasPosition = (iso3: string) => ({
  x: round2((PLACES[iso3][0] / PLANE_WIDTH) * 100),
  y: round2((PLACES[iso3][1] / PLANE_HEIGHT) * 100),
});

/** Whether a box of `size` pixels around a place lies inside the pane. */
function inView(iso3: string, view: WorldView, pane: number, size: { width: number; height: number }): boolean {
  if (view === "world") return true;
  const canvas = canvasWidth(view, pane);
  const { centreX, centreY } = viewFrame(view);
  const dx = Math.abs(PLACES[iso3][0] / PLANE_WIDTH - centreX) * canvas;
  const dy = Math.abs(PLACES[iso3][1] / PLANE_HEIGHT - centreY) * (canvas / MAP_ASPECT);
  return dx + size.width / 2 <= pane / 2 && dy + size.height / 2 <= paneHeight(pane) / 2;
}

export const isInView = (iso3: string, view: WorldView, pane: number) => inView(iso3, view, pane, { width: 0, height: 0 });

/** The box `labelBox` in geometry/build.ts looks for has these proportions. */
const LABEL_SHAPE = 3.5;
const LABEL_HEIGHT = 14;
/** `estimateTextWidth` errs wide by about this much. */
const LABEL_SLACK = 0.92;

/** The countries whose name fits inside their borders, at the narrowest pane of each layout. */
export function fittingNames(view: WorldView, named: readonly { iso3: string; name: string }[]): { iso3: string; name: string; tiers: MapTier[] }[] {
  return named.flatMap(({ iso3, name }) => {
    const width = estimateTextWidth(name) * LABEL_SLACK;
    const tiers = MAP_TIERS.filter((tier) => {
      const pane = LAYOUT_WIDTH[tier];
      const room = (PLACES[iso3][3] / PLANE_WIDTH) * canvasWidth(view, pane);
      return room >= Math.max(width, LABEL_HEIGHT * LABEL_SHAPE) && inView(iso3, view, pane, { width, height: LABEL_HEIGHT });
    });
    return tiers.length > 0 ? [{ iso3, name, tiers }] : [];
  });
}

const WORLD_MARKERS: Record<MapTier, number> = { narrow: 5, wide: 6, roomy: 8 };
/** Markers are this many pixels across, ring included: smaller where the whole world shares a narrow pane. As in world.css. */
export const markerSize = (view: WorldView, tier: MapTier) => (view === "world" ? WORLD_MARKERS[tier] : 8);
/** A country drawn on fewer square pixels than this many per pixel of a marker gets one. */
const isTiny = (iso3: string, pixel: number, marker: number) => PLACES[iso3][2] * pixel ** 2 < marker * 1.5;
/** One without a marker can still be seen, and picked, from this many square pixels. */
const VISIBLE_AREA = 3;

export interface Marker { iso3: string; dx: number; dy: number }

/** How far a marker may stand from its place, in its own widths. */
const MOST_AWAY = 1.5;
const DIRECTIONS = Array.from({ length: 24 }, (_, i) => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)] as const);

/**
 * Countries too small to see in a view, as markers. A marker stands at its
 * place, or beside it: at most one and a half times its width away, and never on another
 * country, which would lend that one a colour that is not its own. No marker
 * overlaps another or sits on the middle of a country that is drawn. Where
 * they crowd, the smallest states keep theirs and the others are left to the
 * closer views. `dx` and `dy` are pixels from the country's place, worked out
 * at the narrowest pane of the layout, so wider ones have more room, not less.
 */
export function smallStates(view: WorldView, tier: MapTier, codes: readonly string[]): Marker[] {
  const pane = LAYOUT_WIDTH[tier];
  const pixel = canvasWidth(view, pane) / PLANE_WIDTH;
  const marker = markerSize(view, tier);
  // Clear space around the middle of a country that is drawn.
  const clearance = marker / 2 + 2.4;
  const points = codes
    .filter((iso3) => isInView(iso3, view, pane))
    .map((iso3) => {
      const [x, y, area, , clear] = PLACES[iso3];
      return { iso3, x: x * pixel, y: y * pixel, area, reach: Math.min(marker * MOST_AWAY, clear * pixel), small: isTiny(iso3, pixel, marker) };
    });
  const middles = points.filter(({ small }) => !small);
  const taken: { x: number; y: number }[] = [];
  const [right, bottom] = [canvasWidth(view, pane), canvasWidth(view, pane) / MAP_ASPECT];
  const isFree = (x: number, y: number) =>
    x > marker / 2 && x < right - marker / 2 && y > marker / 2 && y < bottom - marker / 2 &&
    taken.every((other) => Math.hypot(other.x - x, other.y - y) >= marker) &&
    middles.every((other) => Math.hypot(other.x - x, other.y - y) >= clearance);
  return points
    .filter(({ small }) => small)
    .sort((a, b) => a.area - b.area)
    .flatMap(({ iso3, x, y, reach }): Marker[] => {
      for (let away = 0; away <= reach; away += 0.5) {
        for (const [ux, uy] of away === 0 ? DIRECTIONS.slice(0, 1) : DIRECTIONS) {
          const [dx, dy] = [Math.trunc(ux * away * 100) / 100, Math.trunc(uy * away * 100) / 100];
          if (!isFree(x + dx, y + dy)) continue;
          taken.push({ x: x + dx, y: y + dy });
          return [{ iso3, dx, dy }];
        }
      }
      return [];
    });
}

export interface MapPoint { iso3: string; x: number; y: number }

/** Every country a reader can see in a view, as a point on the canvas in pixels, markers where they are drawn. */
export function pointsInView(view: WorldView, pane: number, codes: readonly string[]): MapPoint[] {
  const canvas = canvasWidth(view, pane);
  const pixel = canvas / PLANE_WIDTH;
  const markers = new Map(smallStates(view, tierOf(pane), codes).map((marker) => [marker.iso3, marker]));
  return codes
    .filter((iso3) => isInView(iso3, view, pane) && (markers.has(iso3) || PLACES[iso3][2] * pixel ** 2 >= VISIBLE_AREA))
    .map((iso3) => ({ iso3, x: PLACES[iso3][0] * pixel + (markers.get(iso3)?.dx ?? 0), y: PLACES[iso3][1] * pixel + (markers.get(iso3)?.dy ?? 0) }));
}

/**
 * The view to read a country in: the one on show if it holds the country at a
 * size that can be read, or else the closest part of the world it belongs to.
 */
export function viewFor(iso3: string, current: WorldView, pane: number): WorldView {
  if (!hasPlace(iso3)) return current;
  const readable = current === "world" ? !isTiny(iso3, canvasWidth("world", pane) / PLANE_WIDTH, markerSize("world", tierOf(pane))) : isInView(iso3, current, pane);
  if (readable) return current;
  const home = regionOf(iso3);
  if (home !== "americas") return home && isInView(iso3, home, pane) ? home : "world";
  const { x, y } = placeOf(iso3);
  return (["caribbean", "south-america", "north-america"] as const).find((view) => {
    const part = extentOf(view);
    return x >= part.x && x <= part.x + part.width && y >= part.y && y <= part.y + part.height;
  }) ?? "world";
}
