export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A mark's box on screen, relative to the chart. */
export interface HitBox extends Box {
  id: string;
  /** The drawing the mark belongs to. A pointer outside it is not asking about the mark. */
  zone?: Box;
}

const contains = (box: Box, x: number, y: number, slack = 0) =>
  x >= box.left - slack && x <= box.right + slack && y >= box.top - slack && y <= box.bottom + slack;

/** How far outside its drawing a mark at the edge can still be picked up, in pixels. */
const ZONE_SLACK = 12;
/** Farther than this from every mark, a pointer is on empty paper. */
export const REACH = 40;

/** A crosshair stop or a full row fills its drawing one way, so the other way it has no limit. */
const spans = ({ left, right, top, bottom, zone }: HitBox) =>
  zone !== undefined && (bottom - top >= 0.9 * (zone.bottom - zone.top) || right - left >= 0.9 * (zone.right - zone.left));

/**
 * The mark closest to a pointer, or null on empty paper and outside the mark's
 * own drawing. Distance is measured to the edge of a box and is zero inside
 * it, so the shape of a mark decides how it is found: a full-height anchor by
 * its x, a full-width row by its y, a dot by both.
 */
export function nearestHit(hits: readonly HitBox[], x: number, y: number): HitBox | null {
  let best: HitBox | null = null;
  let bestEdge = Infinity;
  let bestCentre = Infinity;
  for (const hit of hits) {
    if (hit.zone && !contains(hit.zone, x, y, ZONE_SLACK)) continue;
    const edge = Math.hypot(Math.max(hit.left - x, 0, x - hit.right), Math.max(hit.top - y, 0, y - hit.bottom));
    if (edge > REACH && !spans(hit)) continue;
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
 * Top-left corner for the readout, in the chart's own coordinates. It stands
 * beside its mark where it covers none of the chart's words: above a mark,
 * below it, or to its side; beside a mark as tall as the plot. Where every
 * place would cover a name, a number or an axis, and always on a phone, it
 * docks under the chart, or over it when the screen ends there. A chart that
 * fills the whole screen leaves only the edge of the screen.
 *
 * `room` is the visible area, `words` the boxes it must not cover and `end` the
 * lower edge of the chart, whose upper edge is 0.
 */
export function placeReadout(
  mark: Box,
  readout: Size,
  { room, words, end, docked = false }: { room: Box; words: readonly Box[]; end: number; docked?: boolean },
): { left: number; top: number; docked: boolean } {
  const within = (left: number) => Math.round(Math.max(room.left, Math.min(left, room.right - readout.width)));
  const centred = within((mark.left + mark.right - readout.width) / 2);
  const middle = Math.round((mark.top + mark.bottom - readout.height) / 2);
  const [before, after] = [Math.round(mark.left - GAP - readout.width), Math.round(mark.right + GAP)];
  const upright = mark.bottom - mark.top > TALL && mark.right - mark.left < TALL;
  const places = docked
    ? []
    : upright
      ? [{ left: after, top: Math.round(mark.top) }, { left: before, top: Math.round(mark.top) }]
      : [
          { left: centred, top: Math.round(mark.top - GAP - readout.height) },
          { left: centred, top: Math.round(mark.bottom + GAP) },
          { left: after, top: middle },
          { left: before, top: middle },
        ];
  const free = places.find(({ left, top }) => {
    const [right, bottom] = [left + readout.width, top + readout.height];
    if (left < room.left || right > room.right || top < room.top || bottom > Math.min(room.bottom, end)) return false;
    return words.every((word) => word.right <= left || word.left >= right || word.bottom <= top || word.top >= bottom);
  });
  if (free) return { ...free, docked: false };
  const [over, foot] = [-GAP - readout.height, room.bottom - readout.height - GAP];
  // At the foot of the screen it would hide a mark that is read there.
  const edge = foot < mark.bottom + GAP && foot + readout.height > mark.top - GAP ? room.top + GAP : foot;
  const top = end + GAP <= foot ? end + GAP : over >= room.top ? over : edge;
  return { left: docked ? 0 : within(mark.left), top: Math.round(top), docked: true };
}
