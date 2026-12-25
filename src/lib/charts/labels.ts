import { CHART_TEXT, estimateTextWidth, LAYOUT_WIDTH, round2 } from "./measure";
import type { Tick } from "./scales";

/**
 * Indexes of the ticks whose labels fit side by side in `width` pixels. Both
 * ends always keep theirs; the ones between are dropped evenly.
 */
export function fittingTicks(ticks: readonly Tick[], width: number): number[] {
  const boxes = ticks.map(({ at, label }) => {
    const size = estimateTextWidth(label);
    const centre = (at / 100) * width;
    const left = at < EDGE_TICK ? centre : at > 100 - EDGE_TICK ? centre - size : centre - size / 2;
    return { left, right: left + size };
  });
  const clear = (a: number, b: number) =>
    Math.max(boxes[a].left, boxes[b].left) - Math.min(boxes[a].right, boxes[b].right) >= LABEL_SPACE;
  const last = ticks.length - 1;
  for (let stride = 1; stride < last; stride += 1) {
    const inner = ticks.map((_, i) => i).filter((i) => i > 0 && i < last && i % stride === 0 && clear(i, last));
    const kept = [0, ...inner, last];
    if (kept.every((tick, k) => k === 0 || clear(kept[k - 1], tick))) return kept;
  }
  return last > 0 ? [0, last] : last === 0 ? [0] : [];
}

const LABEL_SPACE = 10;

export type Layout = keyof typeof LAYOUT_WIDTH;
export const LAYOUTS = Object.keys(LAYOUT_WIDTH) as readonly Layout[];

/**
 * The layouts in which each tick is labelled, for a horizontal axis that shares
 * its width with `gutter` pixels of other parts. A gridline is drawn where its
 * label is, so no line is left without a number.
 */
export function tickLayouts(ticks: readonly Tick[], gutter: { narrow: number; wide: number } = { narrow: 0, wide: 0 }): Layout[][] {
  const kept = LAYOUTS.map((layout) => ({
    layout,
    ticks: fittingTicks(ticks, LAYOUT_WIDTH[layout] - (layout === "narrow" ? gutter.narrow : gutter.wide)),
  }));
  return ticks.map((_, i) => kept.flatMap(({ layout, ticks: fitting }) => (fitting.includes(i) ? [layout] : [])));
}

/** For `data-layouts`: undefined where a part shows in every layout. */
export const layoutsAttribute = (layouts: readonly Layout[]): string | undefined =>
  layouts.length === LAYOUTS.length ? undefined : layouts.join(" ");

/** Closer to an end than this, a tick label is set flush with the end of the axis. */
export const EDGE_TICK = 3;

export interface SpreadLabel {
  key: string;
  /** Where the label wants its centre, in pixels. */
  at: number;
  /** Height it needs, in pixels. */
  size: number;
}

/**
 * Moves labels on one line apart by the least that stops them overlapping, in
 * their original order and inside [0, length]. If they cannot all fit they
 * share the overlap evenly, so check `labels * size` against the plot first.
 */
export function spreadLabels(labels: readonly SpreadLabel[], length: number): Map<string, number> {
  const groups: { items: SpreadLabel[]; size: number; centre: number }[] = [];
  const clamp = (centre: number, size: number) =>
    Math.max(size / 2, Math.min(length - size / 2, centre));
  for (const label of [...labels].sort((a, b) => a.at - b.at)) {
    let group = { items: [label], size: label.size, centre: clamp(label.at, label.size) };
    while (groups.length > 0) {
      const previous = groups[groups.length - 1];
      if (previous.centre + previous.size / 2 <= group.centre - group.size / 2) break;
      groups.pop();
      const items = [...previous.items, ...group.items];
      const size = previous.size + group.size;
      // The group centre that minimises total squared movement of its members.
      let offset = -size / 2;
      let sum = 0;
      for (const item of items) {
        sum += item.at - (offset + item.size / 2);
        offset += item.size;
      }
      group = { items, size, centre: clamp(sum / items.length, size) };
    }
    groups.push(group);
  }
  const positions = new Map<string, number>();
  for (const group of groups) {
    let cursor = group.centre - group.size / 2;
    for (const item of group.items) {
      positions.set(item.key, round2(cursor + item.size / 2));
      cursor += item.size;
    }
  }
  return positions;
}

export interface LabelTarget {
  key: string;
  label: string;
  /** The mark, in plot units. */
  x: number;
  y: number;
  /** The mark's radius in pixels. */
  r: number;
}

/** Spread onto `PlotLabel`. */
export interface PlacedLabel {
  key: string;
  label: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  align: "start" | "center" | "end";
  /** Fits only from the wide layout up. */
  wideOnly: boolean;
}

export interface LabelPlacement {
  placed: PlacedLabel[];
  /** Names with no free space in each layout. State them in the notes or the legend. */
  unplaced: { wide: string[]; narrow: string[] };
}

interface Box {
  /** Horizontal anchor in plot units; edges are pixels from it. */
  x: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** True when two boxes stay apart at `width` and at every greater width. */
function staysApart(a: Box, b: Box, width: number): boolean {
  if (a.bottom <= b.top || b.bottom <= a.top) return true;
  // Widening pushes marks apart in the order of their anchors, never past each other.
  const clears = (first: Box, second: Box) =>
    first.x <= second.x && ((second.x - first.x) / 100) * width + second.left >= first.right;
  return clears(a, b) || clears(b, a);
}

/**
 * Names dots without covering any dot or other name. Earlier targets win a
 * contested space. Names are placed for the narrow layout first; the wide
 * layout keeps those where they are and adds the ones it has room for.
 *
 * `gutter` is the width taken by the y axis and any end labels, in pixels.
 */
export function placeLabels(
  targets: readonly LabelTarget[],
  options: { height: number; gutter?: number; obstacles?: readonly Omit<LabelTarget, "key" | "label">[] },
): LabelPlacement {
  const { height, gutter = 48, obstacles = [] } = options;
  const boxOf = (mark: Omit<LabelTarget, "key" | "label">): Box => {
    const y = (mark.y / 100) * height;
    return { x: mark.x, left: -mark.r, right: mark.r, top: y - mark.r, bottom: y + mark.r };
  };
  const taken = [...targets, ...obstacles].map(boxOf);
  const placed: PlacedLabel[] = [];
  const place = (target: LabelTarget, width: number, wideOnly: boolean): boolean => {
    const size = estimateTextWidth(target.label);
    const y = (target.y / 100) * height;
    const beside = target.r + 5;
    const beyond = target.r + CHART_TEXT.line / 2 + 1;
    const positions: Pick<PlacedLabel, "dx" | "dy" | "align">[] = [
      { dx: beside, dy: 0, align: "start" },
      { dx: -beside, dy: 0, align: "end" },
      { dx: 0, dy: -beyond, align: "center" },
      { dx: 0, dy: beyond, align: "center" },
      { dx: beside - 2, dy: -beyond + 4, align: "start" },
      { dx: beside - 2, dy: beyond - 4, align: "start" },
      { dx: -beside + 2, dy: -beyond + 4, align: "end" },
      { dx: -beside + 2, dy: beyond - 4, align: "end" },
    ];
    const free = positions.find(({ dx, dy, align }) => {
      const left = align === "start" ? dx : align === "end" ? dx - size : -size / 2;
      const box: Box = {
        x: target.x,
        left,
        right: left + size,
        top: y + dy - CHART_TEXT.line / 2,
        bottom: y + dy + CHART_TEXT.line / 2,
      };
      const anchor = (target.x / 100) * width;
      if (box.top < 0 || box.bottom > height || anchor + box.left < 0 || anchor + box.right > width) return false;
      if (!taken.every((other) => staysApart(box, other, width))) return false;
      taken.push(box);
      return true;
    });
    if (free) placed.push({ key: target.key, label: target.label, x: target.x, y: target.y, wideOnly, ...free });
    return free !== undefined;
  };
  const crowded = targets.filter((target) => !place(target, LAYOUT_WIDTH.narrow - gutter, false));
  const homeless = crowded.filter((target) => !place(target, LAYOUT_WIDTH.wide - gutter, true));
  const names = (list: readonly LabelTarget[]) => list.map(({ label }) => label);
  return { placed, unplaced: { narrow: names(crowded), wide: names(homeless) } };
}

export interface ValueLabel {
  key: string;
  /** The value it names, in plot units. */
  at: number;
  label: string;
  /** Bold text runs wider. */
  strong?: boolean;
}

export interface StackedLabel extends ValueLabel, Pick<PlacedLabel, "dx" | "align"> {
  /** 0 is the line next to the marks. */
  line: number;
}

const SPACE = 12;
const BOLD = 1.08;

const widthOf = ({ label, strong }: ValueLabel) => Math.ceil(estimateTextWidth(label) * (strong ? BOLD : 1));

/**
 * Names values along one side of a strip. Every label is kept: they share a
 * line while they fit, each moved by the least that keeps them apart and
 * inside the plot, and take another line when they do not. A label also stays
 * clear of the pointers that run past it from the lines further out.
 *
 * Offsets are worked out for a plot `width` pixels wide and hold at any greater
 * width, because widening only moves the values further apart.
 */
export function stackLabels(labels: readonly ValueLabel[], width: number): { lines: number; labels: StackedLabel[] } {
  const lines: ValueLabel[][] = [];
  for (const label of labels) {
    const line = lines[lines.length - 1];
    const taken = line?.reduce((sum, other) => sum + widthOf(other) + SPACE, 0) ?? Infinity;
    if (taken + widthOf(label) <= width) line.push(label);
    else lines.push([label]);
  }
  const placed = lines.flatMap((line, i) => {
    const pointers = lines.slice(i + 1).flat().map((label) => ({ ...label, key: `pointer ${label.key}`, label: "" }));
    // Half of the space hangs over each end of the plot, where nothing else is.
    const centres = spreadLabels(
      [...line, ...pointers].map((label) => ({ key: label.key, at: (label.at / 100) * width + SPACE / 2, size: widthOf(label) + SPACE })),
      width + SPACE,
    );
    return line.map((label): StackedLabel => {
      const value = (label.at / 100) * width;
      const centre = (centres.get(label.key) as number) - SPACE / 2;
      const half = widthOf(label) / 2;
      // Widths are upper estimates, so a label pushed to an end is set from that end.
      if (centre - half < 1) return { ...label, line: i, align: "start", dx: round2(centre - half - value) };
      if (centre + half > width - 1) return { ...label, line: i, align: "end", dx: round2(centre + half - value) };
      return { ...label, line: i, align: "center", dx: round2(centre - value) };
    });
  });
  return { lines: lines.length, labels: placed };
}

export interface FlagLabel extends ValueLabel {
  /** 0 is the line next to the marks. */
  line: number;
  align: "start" | "end";
}

const POLE = 4;

/**
 * Names dates along a line like flags on poles: each starts right at its own
 * pointer and takes the lowest line where nothing is in its way, so a name is
 * never far from its date. Where the plot ends too soon a name hangs to the
 * left of its pointer. No name lies over another, and none over a pointer that
 * runs past it while there is any way to avoid that; on a phone with a crowded
 * year a pointer may pass behind a name, which keeps its halo.
 */
export function flagLabels(labels: readonly ValueLabel[], width: number): { lines: number; labels: FlagLabel[] } {
  const all = labels.map((label) => ({ label, x: (label.at / 100) * width, size: widthOf(label) + POLE + SPACE / 2 })).sort((a, b) => a.x - b.x);
  type Flag = (typeof all)[number];
  const left = new Set(all.filter(({ x, size }) => x + size > width + SPACE / 2));
  const reach = (item: Flag) => (left.has(item) ? [item.x - item.size, item.x] : [item.x, item.x + item.size]);
  /** The pointer of the other would run through this name, so the name goes above it. */
  const over = (item: Flag, other: Flag) => item !== other && other.x >= reach(item)[0] && other.x <= reach(item)[1] && (other.x !== item.x || all.indexOf(other) > all.indexOf(item));
  // Two names that each cross the other's pointer: the first hangs left as well, where it has room.
  for (let before = -1; before !== left.size; ) {
    before = left.size;
    for (const item of all) if (!left.has(item) && item.x >= item.size && [...left].some((other) => over(item, other) && over(other, item))) left.add(item);
  }
  const lineOf = new Map<Flag, number>();
  for (let waiting = [...all].reverse(); waiting.length > 0; ) {
    const next = waiting.find((item) => !waiting.some((other) => over(item, other))) ?? waiting[0];
    waiting = waiting.filter((item) => item !== next);
    const [from, to] = reach(next);
    let line = 1 + Math.max(-1, ...[...lineOf].flatMap(([other, at]) => (over(next, other) ? [at] : [])));
    while ([...lineOf].some(([other, at]) => at === line && reach(other)[0] < to && from < reach(other)[1])) line += 1;
    lineOf.set(next, line);
  }
  return {
    lines: 1 + Math.max(-1, ...lineOf.values()),
    labels: all.map((item) => ({ ...item.label, line: lineOf.get(item) as number, align: left.has(item) ? "end" : "start" })),
  };
}
