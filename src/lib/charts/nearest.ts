/** A mark's box on screen, relative to the chart. */
export interface HitBox {
  id: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The mark closest to a pointer. Distance is measured to the edge of a box and
 * is zero inside it, so the shape of a mark decides how it is found: a
 * full-height anchor by its x, a full-width row by its y, a dot by both.
 */
export function nearestHit(hits: readonly HitBox[], x: number, y: number): HitBox | null {
  let best: HitBox | null = null;
  let bestEdge = Infinity;
  let bestCentre = Infinity;
  for (const hit of hits) {
    const edge = Math.hypot(Math.max(hit.left - x, 0, x - hit.right), Math.max(hit.top - y, 0, y - hit.bottom));
    const centre = Math.hypot((hit.left + hit.right) / 2 - x, (hit.top + hit.bottom) / 2 - y);
    if (edge < bestEdge || (edge === bestEdge && centre < bestCentre)) {
      best = hit;
      bestEdge = edge;
      bestCentre = centre;
    }
  }
  return best;
}

export interface Size {
  width: number;
  height: number;
}

const GAP = 10;
const TALL = 96;

/**
 * Top-left corner for the readout: above the mark, below it when there is no
 * room, or beside it when the mark is as tall as the plot. Always inside
 * `room`, the visible area in the chart's own coordinates.
 */
export function placeReadout(
  mark: Omit<HitBox, "id">,
  readout: Size,
  room: Omit<HitBox, "id">,
): { left: number; top: number } {
  const fit = (value: number, size: number, low: number, high: number) =>
    Math.round(Math.max(low, Math.min(value, high - size)));
  if (mark.bottom - mark.top > TALL && mark.right - mark.left < TALL) {
    const after = mark.right + GAP;
    const left = after + readout.width <= room.right ? after : mark.left - GAP - readout.width;
    return {
      left: fit(left, readout.width, room.left, room.right),
      top: fit(mark.top, readout.height, room.top, room.bottom),
    };
  }
  const above = mark.top - GAP - readout.height;
  return {
    left: fit((mark.left + mark.right - readout.width) / 2, readout.width, room.left, room.right),
    top: Math.round(above >= room.top ? above : mark.bottom + GAP),
  };
}
