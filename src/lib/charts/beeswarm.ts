import { LAYOUT_WIDTH, round2 } from "./measure";

export interface SwarmItem {
  key: string;
  /** Position along the scale, in plot units (0 to 100). */
  at: number;
  /** Radius in pixels. The same for every dot of a swarm, so that rows line up. */
  r: number;
}

export interface Swarm {
  /** Plot height in pixels that holds every dot. */
  height: number;
  /** Centre of each dot across the scale, in plot units of `height`. */
  y: ReadonlyMap<string, number>;
}

/** The same number for the same key on every machine (FNV-1a). */
function scramble(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619) >>> 0;
  return hash;
}

/**
 * Packs dots by exact circle collision until none overlap, keeping every value
 * exactly where the scale puts it. Each dot takes the vertical position nearest
 * the centre that clears every already-placed neighbour (`dx² + dy² >= (r_i +
 * r_j + gap)²`), breaking ties toward the emptier side so a crowd grows evenly
 * both ways and its silhouette follows the real distribution. `first`, the
 * subject of the figure, keeps the centre line.
 *
 * Dots are placed in a scrambled order that depends only on their keys. Placed
 * from left to right they would fan out in arrowheads, which look like a
 * pattern in the data.
 *
 * Worked out for a plot `width` pixels wide; the result holds at any greater
 * width, because widening the plot only increases horizontal separation.
 */
export function beeswarm(
  items: readonly SwarmItem[],
  { width = LAYOUT_WIDTH.wide, gap = 1.5, first }: { width?: number; gap?: number; first?: string } = {},
): Swarm {
  if (items.length === 0) return { height: 1, y: new Map() };
  const placed: { key: string; x: number; y: number; r: number }[] = [];
  let above = 0;
  let below = 0;
  const order = [...items].sort(
    (a, b) => Number(b.key === first) - Number(a.key === first) || scramble(a.key) - scramble(b.key) || (a.key < b.key ? -1 : 1),
  );
  // Small epsilon keeps tangent circles strictly clear after rounding.
  const EPS = 0.02;
  for (const item of order) {
    const x = (item.at / 100) * width;
    const nearby: { y: number; dy: number }[] = [];
    for (const other of placed) {
      const minDist = item.r + other.r + gap;
      const dx = Math.abs(x - other.x);
      if (dx < minDist) {
        nearby.push({ y: other.y, dy: Math.sqrt(minDist * minDist - dx * dx) + EPS });
      }
    }
    const clear = (cy: number) => nearby.every(({ y, dy }) => Math.abs(cy - y) >= dy - EPS / 2);
    const candidates = [0];
    for (const { y, dy } of nearby) {
      candidates.push(y - dy, y + dy);
    }
    const valid = candidates.filter(clear);
    let chosen = 0;
    let bestAbs = Infinity;
    for (const cy of valid) {
      const abs = Math.abs(cy);
      if (abs < bestAbs - 0.05) {
        bestAbs = abs;
        chosen = cy;
      } else if (Math.abs(abs - bestAbs) <= 0.05) {
        // Tie-break toward the lighter half so crowds grow symmetrically.
        const preferNegative = above <= below;
        if ((preferNegative && cy < chosen) || (!preferNegative && cy > chosen)) {
          chosen = cy;
        }
      }
    }
    if (chosen < 0) above += 1;
    else if (chosen > 0) below += 1;
    placed.push({ key: item.key, x, y: chosen, r: item.r });
  }
  const extent = Math.max(0, ...placed.map(({ y, r }) => Math.abs(y) + r));
  const half = Math.max(0.5, extent + gap / 2);
  const height = round2(2 * half);
  return {
    height,
    y: new Map(placed.map(({ key, y }) => [key, round2(((y + half) * 100) / height)])),
  };
}
