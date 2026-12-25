import { LAYOUT_WIDTH, round2 } from "./measure";

export interface SwarmItem {
  key: string;
  /** Position along the scale, in plot units (0 to 100). */
  at: number;
  /** Radius in pixels. */
  r: number;
}

export interface Swarm {
  /** Plot height in pixels that holds every dot. */
  height: number;
  /** Centre of each dot across the scale, in plot units of `height`. */
  y: ReadonlyMap<string, number>;
}

/**
 * Pushes dots sideways until none overlap, keeping every value exactly where
 * the scale puts it. Worked out for a plot `width` pixels wide; the result
 * holds at any greater width.
 */
export function beeswarm(
  items: readonly SwarmItem[],
  { width = LAYOUT_WIDTH.wide, gap = 1 }: { width?: number; gap?: number } = {},
): Swarm {
  const placed: { x: number; y: number; r: number }[] = [];
  const offsets = new Map<string, number>();
  const order = [...items].sort((a, b) => a.at - b.at || b.r - a.r || (a.key < b.key ? -1 : 1));
  for (const item of order) {
    const x = (item.at / 100) * width;
    const near = placed.filter((dot) => Math.abs(dot.x - x) < dot.r + item.r + gap);
    // Resting places: the centre line, and touching each neighbour above or below.
    const candidates = [0];
    for (const dot of near) {
      const reach = dot.r + item.r + gap;
      const dy = Math.sqrt(Math.max(0, reach ** 2 - (dot.x - x) ** 2));
      candidates.push(dot.y - dy, dot.y + dy);
    }
    const y = candidates
      .sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)
      .find((candidate) =>
        near.every((dot) => Math.hypot(dot.x - x, dot.y - candidate) >= dot.r + item.r + gap - 1e-6),
      ) as number;
    placed.push({ x, y, r: item.r });
    offsets.set(item.key, y);
  }
  const half = Math.ceil(Math.max(0, ...placed.map((dot) => Math.abs(dot.y) + dot.r)) + gap);
  const height = Math.max(1, half * 2);
  return {
    height,
    y: new Map([...offsets].map(([key, y]) => [key, round2(((y + half) / height) * 100)])),
  };
}

/** The same swarm for both layouts: spread `Plot` heights and `PlotDot` positions from it. */
export function responsiveSwarm(items: readonly SwarmItem[], gap = 1): { wide: Swarm; narrow: Swarm } {
  return {
    wide: beeswarm(items, { width: LAYOUT_WIDTH.wide, gap }),
    narrow: beeswarm(items, { width: LAYOUT_WIDTH.narrow, gap }),
  };
}
