import type { MapPoint } from "./layout";

/** The point nearest to a pointer, if one is within `radius` pixels. */
export function nearestPoint(points: readonly MapPoint[], x: number, y: number, radius: number): MapPoint | null {
  let best: MapPoint | null = null;
  let closest = radius;
  for (const point of points) {
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance <= closest) [best, closest] = [point, distance];
  }
  return best;
}

export type Direction = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

const HEADING: Record<Direction, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

/** The next country in a direction: near, and more or less straight ahead. Null at the edge of the map. */
export function stepFrom(points: readonly MapPoint[], iso3: string, direction: Direction): string | null {
  const from = points.find((point) => point.iso3 === iso3);
  if (!from) return null;
  const [hx, hy] = HEADING[direction];
  let best: string | null = null;
  let lowest = Infinity;
  for (const point of points) {
    const ahead = (point.x - from.x) * hx + (point.y - from.y) * hy;
    const aside = Math.abs((point.x - from.x) * hy - (point.y - from.y) * hx);
    if (ahead <= 0 || aside > ahead) continue;
    // Width of the circle that starts here, lies straight ahead and reaches the next one.
    const cost = (ahead ** 2 + aside ** 2) / ahead;
    if (cost < lowest) [best, lowest] = [point.iso3, cost];
  }
  return best;
}

/** The next name that starts with a letter, going round from the current one. */
export function nextByLetter<T extends { iso3: string; name: string }>(named: readonly T[], iso3: string | null, letter: string): T | null {
  const plain = (text: string) => text.normalize("NFD").replace(/^The /, "").slice(0, 1).toLowerCase();
  const start = named.findIndex((place) => place.iso3 === iso3) + 1;
  const round = [...named.slice(start), ...named.slice(0, start)];
  return round.find(({ name }) => plain(name) === plain(letter)) ?? null;
}
