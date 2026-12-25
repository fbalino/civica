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
 * Stacks dots in even rows until none overlap, keeping every value exactly
 * where the scale puts it. A dot takes the row nearest the centre that has room
 * for it, and the emptier side when two are as near, so a crowd grows evenly
 * both ways and its outline shows only how many values are close together.
 * `first`, the subject of the figure, keeps the centre row.
 *
 * Dots are placed in a scrambled order that depends only on their keys. Placed
 * from left to right they would fan out in arrowheads, which look like a
 * pattern in the data.
 *
 * Worked out for a plot `width` pixels wide; the result holds at any greater
 * width.
 */
export function beeswarm(
  items: readonly SwarmItem[],
  { width = LAYOUT_WIDTH.wide, gap = 1, first }: { width?: number; gap?: number; first?: string } = {},
): Swarm {
  const reach = 2 * Math.max(0, ...items.map(({ r }) => r)) + gap;
  const rows = new Map<number, number[]>();
  const rowOf = new Map<string, number>();
  const order = [...items].sort(
    (a, b) => Number(b.key === first) - Number(a.key === first) || scramble(a.key) - scramble(b.key) || (a.key < b.key ? -1 : 1),
  );
  const held = (row: number) => rows.get(row)?.length ?? 0;
  const isFree = (row: number, x: number) => (rows.get(row) ?? []).every((other) => Math.abs(other - x) >= reach);
  for (const item of order) {
    const x = (item.at / 100) * width;
    let row = 0;
    for (let away = 0; ; away += 1) {
      const free = (away === 0 ? [0] : [-away, away]).filter((candidate) => isFree(candidate, x));
      if (free.length === 0) continue;
      row = free.reduce((best, next) => (held(next) < held(best) ? next : best));
      break;
    }
    rows.set(row, [...(rows.get(row) ?? []), x]);
    rowOf.set(item.key, row);
  }
  const furthest = Math.max(0, ...[...rows.keys()].map(Math.abs));
  const height = Math.max(1, (2 * furthest + 1) * reach);
  return {
    height,
    y: new Map([...rowOf].map(([key, row]) => [key, round2(((row + furthest + 0.5) * reach * 100) / height)])),
  };
}

/** The same swarm for both layouts: spread `Plot` heights and `PlotDot` positions from it. */
export function responsiveSwarm(items: readonly SwarmItem[], { gap = 1, first }: { gap?: number; first?: string } = {}): { wide: Swarm; narrow: Swarm } {
  return {
    wide: beeswarm(items, { width: LAYOUT_WIDTH.wide, gap, first }),
    narrow: beeswarm(items, { width: LAYOUT_WIDTH.narrow, gap, first }),
  };
}
