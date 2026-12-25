import { allPlaces, hasPlace, placeOf, WORLD_VIEWS } from "./layout";

interface Frame { x: number; y: number; width: number; height: number }

export interface Locator {
  /** The part of the world in the picture, in the map's own units. */
  frame: Frame;
  region: string;
  /** Codes drawn pale around the country. */
  around: string[];
  /** Where a country too small to see lies. */
  mark: { x: number; y: number } | null;
}

/** A country that fills less of the picture than this gets a ring. */
const VISIBLE = 0.0006;
const NAMES: Readonly<Record<string, string>> = { world: "the world", caribbean: "the Caribbean" };

const holds = ({ x, y, width, height }: Frame, point: { x: number; y: number }, edge = 0) =>
  point.x >= x - edge && point.x <= x + width + edge && point.y >= y - edge && point.y <= y + height + edge;

/** Slides a picture just far enough that a ring near its edge is whole. */
function aroundMark(frame: Frame, { x, y }: { x: number; y: number }): Frame {
  const room = frame.width / 16;
  const slide = (from: number, length: number, at: number) => Math.max(at + room - length, Math.min(from, at - room));
  return { ...frame, x: slide(frame.x, frame.width, x), y: slide(frame.y, frame.height, y) };
}

/** The closest named view of the world map that holds the country. */
export function locatorOf(iso3: string): Locator | null {
  if (!hasPlace(iso3)) return null;
  const place = placeOf(iso3);
  const size = (frame: Frame) => frame.width * frame.height;
  const fits = WORLD_VIEWS.filter(({ id, extent }) => id === "world" || (holds(extent, place) && place.area < size(extent) / 4));
  const view = fits.reduce((closest, each) => (size(each.extent) < size(closest.extent) ? each : closest));
  const edge = view.extent.width / 4;
  const marked = place.area < size(view.extent) * VISIBLE;
  return {
    frame: marked ? aroundMark(view.extent, place) : view.extent,
    region: NAMES[view.id] ?? view.label,
    around: allPlaces.filter((code) => code !== iso3 && holds(view.extent, placeOf(code), edge)),
    mark: marked ? { x: place.x, y: place.y } : null,
  };
}
