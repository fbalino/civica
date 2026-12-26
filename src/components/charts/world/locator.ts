import boxes from "./geometry/boxes.json";
import outside from "./geometry/outside.json";
import { UNITS_PER_KM2 } from "./geometry/projection";
import { allPlaces, extent, hasPlace, placeOf, WORLD_VIEWS } from "./layout";
import { regionOf } from "./tiles";

interface Frame { x: number; y: number; width: number; height: number }

export interface Locator {
  /** The part of the world in the picture, in the map's own units. */
  frame: Frame;
  /** "South America", for the sentence that replaces the picture. */
  region: string;
  /** Codes drawn as plain land around the country. */
  around: readonly string[];
  /** Land runs on past the picture, so its edges fade. */
  runsOn: boolean;
  /** Where a country too small to see lies. */
  mark: { x: number; y: number } | null;
}

interface Region {
  name: string;
  frame: Frame;
  /** A continent with sea around it is drawn alone: these codes and no neighbours. */
  only?: readonly string[];
}

const BOXES = boxes as unknown as Readonly<Record<string, readonly [number, number, number, number]>>;
/** Whether the map has a shape to frame. Many territories have none, and one it only places has no size. */
export const hasReach = (iso3: string) => iso3 in BOXES && BOXES[iso3][2] > BOXES[iso3][0];
export const reachOf = (iso3: string): Frame => {
  const [left, top, right, bottom] = BOXES[iso3];
  return { x: left, y: top, width: right - left, height: bottom - top };
};

const OUTSIDE: Readonly<Record<string, number>> = outside;
/**
 * The land inside the frame `reachOf` gives, in km², and the share of the
 * country's land on this map that lies beyond it: French Guiana, an ocean away
 * from France, is in no picture of France alone.
 */
export const drawnLand = (iso3: string): { area: number; leftOut: number } => {
  const leftOut = OUTSIDE[iso3] ?? 0;
  return { area: (placeOf(iso3).area * (1 - leftOut)) / UNITS_PER_KM2, leftOut };
};

const size = ({ width, height }: Frame) => width * height;
const union = (a: Frame, b: Frame): Frame => {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
};
const pad = ({ x, y, width, height }: Frame, by: number): Frame => ({ x: x - by, y: y - by, width: width + 2 * by, height: height + 2 * by });
const meet = (a: Frame, b: Frame) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const view = (id: (typeof WORLD_VIEWS)[number]["id"]) => WORLD_VIEWS.find((each) => each.id === id)!.extent;

const SOUTH_AMERICA = ["ARG", "BOL", "BRA", "CHL", "COL", "ECU", "GUY", "PER", "PRY", "SUR", "URY", "VEN"];
const NORTH_AMERICA = allPlaces.filter((code) => regionOf(code) === "americas" && !SOUTH_AMERICA.includes(code));
const AFRICA = allPlaces.filter((code) => regionOf(code) === "africa");
/** The picture holds the continent's larger states; far islands would only shrink it. */
const alone = (name: string, codes: readonly string[]): Region => ({
  name,
  only: codes,
  frame: codes.filter((code) => placeOf(code).area > 200).map(reachOf).reduce(union),
});

const REGIONS = {
  south: [alone("South America", SOUTH_AMERICA)],
  americas: [{ name: "Central America and the Caribbean", frame: extent(-92, 7, -58, 27) }, alone("North America", NORTH_AMERICA)],
  africa: [alone("Africa", AFRICA)],
  europe: [{ name: "Europe", frame: view("europe") }],
  asia: [{ name: "West Asia", frame: extent(24, 11, 64, 44) }, { name: "Asia", frame: view("asia") }],
  oceania: [{ name: "Oceania", frame: extent(112, -47, 190, 20) }],
} satisfies Record<string, readonly Region[]>;
const EVERYWHERE: readonly Region[] = Object.values(REGIONS).flat();
const WORLD: Region = { name: "the world", frame: view("world") };

/** A picture may grow this much to hold a country whole. Past that, the world is the better picture. */
const STRETCH = 1.6;
/** Share of the picture that fades out at each side, as `--locator-fade` in locator-map.css. */
const FADE = 0.1;
/** A country that fills less of the picture than this gets a ring. */
const VISIBLE = 0.0006;

/** The region's picture, large enough that the whole country stands clear of its edges. */
function holding(region: Region, country: Frame): Frame {
  const across = Math.max(region.frame.width, country.width);
  return union(region.frame, pad(country, across * (region.only ? 0.05 : FADE * 1.4)));
}

/** The closest part of the world that shows the whole country. */
export function locatorOf(iso3: string): Locator | null {
  if (!hasPlace(iso3)) return null;
  const [place, country] = [placeOf(iso3), reachOf(iso3)];
  const home = SOUTH_AMERICA.includes(iso3) ? "south" : regionOf(iso3);
  const [closest = { region: WORLD, frame: WORLD.frame }] = (home ? REGIONS[home] : EVERYWHERE)
    .map((region: Region) => ({ region, frame: holding(region, country) }))
    .filter(({ region, frame }) => size(frame) <= size(region.frame) * STRETCH)
    .sort((a, b) => size(a.frame) - size(b.frame));
  const { region, frame } = closest;
  // French Guiana is part of the shape of France.
  const shown = region.only ? [...region.only, "FRA"] : region === WORLD ? allPlaces : allPlaces.filter((code) => meet(frame, reachOf(code)));
  return {
    frame,
    region: region.name,
    around: shown.filter((code) => code !== iso3),
    runsOn: !region.only && region !== WORLD,
    mark: place.area < size(frame) * VISIBLE ? { x: place.x, y: place.y } : null,
  };
}
