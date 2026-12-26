import { MAP_W, proj } from "@/components/atlas/map-geom";

/**
 * The world map's plane: Equal Earth, so a country's area on the page is its
 * area on the ground. The cut runs down the Bering Strait (169°W), which keeps
 * Russia, Fiji and the Pacific states in one piece.
 *
 * Units are whole numbers across a map 10,000 wide.
 */

/** The meridian in the middle of the map. */
export const CENTRE_LONGITUDE = 11;
const NORTH = 84;
/** Room over the Arctic, in plane units, so that Greenland does not look cut off by the edge. */
const HEADROOM = 130;
const SOUTH = -56;

const A = [1.340264, -0.081106, 0.000893, 0.003796] as const;
const HALF_ROOT_3 = Math.sqrt(3) / 2;
const RADIANS = Math.PI / 180;

/** Equal Earth on a unit sphere. `lon` counts from the centre meridian. */
function equalEarth(lon: number, lat: number): [number, number] {
  const l = Math.asin(HALF_ROOT_3 * Math.sin(lat * RADIANS));
  const l2 = l * l;
  const l6 = l2 ** 3;
  return [
    (lon * RADIANS * Math.cos(l)) / (HALF_ROOT_3 * (A[0] + 3 * A[1] * l2 + l6 * (7 * A[2] + 9 * A[3] * l2))),
    l * (A[0] + A[1] * l2 + l6 * (A[2] + A[3] * l2)),
  ];
}

export const PLANE_WIDTH = 10_000;
const SCALE = PLANE_WIDTH / (2 * equalEarth(180, 0)[0]);
/** The radius of a sphere with the Earth's surface, in km. */
const EARTH_RADIUS = 6371.0072;
/** Square plane units to one km², the same everywhere on the map. */
export const UNITS_PER_KM2 = (SCALE / EARTH_RADIUS) ** 2;
const TOP = equalEarth(0, NORTH)[1];
export const PLANE_HEIGHT = HEADROOM + Math.round((TOP - equalEarth(0, SOUTH)[1]) * SCALE);

/** Longitude counted from the centre meridian, -180 to 180. */
export const fromCentre = (lon: number) => ((((lon - CENTRE_LONGITUDE + 180) % 360) + 360) % 360) - 180;

/** Plane position of a point whose longitude already counts from the centre. */
export function toPlane(lonFromCentre: number, lat: number): [number, number] {
  const [x, y] = equalEarth(lonFromCentre, lat);
  return [Math.round(x * SCALE + PLANE_WIDTH / 2), HEADROOM + Math.round((TOP - y) * SCALE)];
}

const [ORIGIN_X, ORIGIN_Y] = proj(0, 0);
const DEGREE_X = MAP_W / 360;
const DEGREE_Y = proj(0, 1)[1] - ORIGIN_Y;
/** The rectangle `map-geom` draws in, back to degrees. */
export const unproject = (x: number, y: number): [number, number] => [(x - ORIGIN_X) / DEGREE_X, (y - ORIGIN_Y) / DEGREE_Y];
