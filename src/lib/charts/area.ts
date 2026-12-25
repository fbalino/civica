import { round2 } from "./measure";

export interface AreaItem {
  key: string;
  /** Zero or more. An item at zero gets no tile. */
  value: number;
}

export interface AreaTile {
  key: string;
  /** Edges in plot units. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * Squarified area layout (Bruls, Huizing and van Wijk, 2000): tile areas are
 * exactly proportional to values. `aspect` is width divided by height of the
 * plot it will be drawn in; it keeps tiles close to square.
 */
export function areaLayout(items: readonly AreaItem[], aspect = 1.6): AreaTile[] {
  const queue = items.filter((item) => item.value > 0).sort((a, b) => b.value - a.value || (a.key < b.key ? -1 : 1));
  if (items.some((item) => !Number.isFinite(item.value) || item.value < 0)) {
    throw new RangeError("Area values must be zero or more; list missing items beside the chart");
  }
  const total = queue.reduce((sum, item) => sum + item.value, 0);
  const width = 100 * aspect;
  const height = 100;
  const scale = (width * height) / (total || 1);
  const tiles: AreaTile[] = [];
  let x = 0;
  let y = 0;
  while (queue.length > 0) {
    const side = Math.min(width - x, height - y);
    const row: typeof queue = [];
    let sum = 0;
    const worst = (areas: number[], areaSum: number) =>
      Math.max(...areas.map((area) => Math.max((side ** 2 * area) / areaSum ** 2, areaSum ** 2 / (side ** 2 * area))));
    while (queue.length > 0) {
      const next = queue[0].value * scale;
      const areas = row.map((item) => item.value * scale);
      if (row.length > 0 && worst([...areas, next], sum + next) > worst(areas, sum)) break;
      row.push(queue.shift() as (typeof queue)[number]);
      sum += next;
    }
    const across = width - x >= height - y;
    const thickness = sum / side;
    let along = across ? y : x;
    for (const item of row) {
      const length = (item.value * scale) / thickness;
      const box = across
        ? { x0: x, x1: x + thickness, y0: along, y1: along + length }
        : { x0: along, x1: along + length, y0: y, y1: y + thickness };
      along += length;
      tiles.push({
        key: item.key,
        x0: round2(box.x0 / aspect),
        x1: round2(box.x1 / aspect),
        y0: round2(box.y0),
        y1: round2(box.y1),
      });
    }
    if (across) x += thickness;
    else y += thickness;
  }
  return tiles;
}
