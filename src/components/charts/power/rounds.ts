import { estimateTextWidth, formatChartValue, LAYOUT_WIDTH, round2, type Layout } from "@/lib/charts";

export interface RoundShare {
  id: string;
  name: string;
  /** Surname or abbreviation for small screens. */
  short?: string;
  /** Percent of the votes counted in this round, as the source gives it. */
  share: number;
  /** A sourced party colour. Without one the candidate takes a palette slot. */
  color?: string;
  /** The source's own remainder, such as "Others". */
  remainder?: boolean;
}

export interface Round {
  name: string;
  date?: string;
  shares: readonly RoundShare[];
}

/** Where a name stands over its part of the bar, in plot units. */
export interface NamePlace {
  at: number;
  align: "start" | "end";
}

export interface RoundSegment extends RoundShare {
  /** Edges in plot units from the left. */
  x0: number;
  x1: number;
  /** Null where the name has no room; it is then listed under the bars. */
  names: Record<Layout, NamePlace | null>;
}

export interface RoundsLayout {
  first: RoundSegment[];
  runoff: RoundSegment[];
  /** Candidates of both rounds, with the edges their band joins. */
  bands: { id: string; from: [number, number]; to: [number, number] }[];
  /** Rounds whose shares fall short of 100, with the part the source leaves out. */
  unlisted: { round: string; share: number }[];
}

/** Type size of a name in rounds.css, and the least space between two. */
const NAME_SIZE = 13;
const GAP = 14;

/**
 * Two bars on one scale of 0 to 100. The two leading finalists grow from
 * opposite ends, so whoever crosses the middle of the runoff bar has more than
 * half. Eliminated candidates sit between them, where they were.
 *
 * The finalists are always named at their ends. Between them a name starts
 * where its part does, or as near to it as the names before it allow.
 */
export function roundsLayout(first: Round, runoff: Round): RoundsLayout | { problem: string } {
  for (const round of [first, runoff]) {
    const sum = round.shares.reduce((total, { share }) => total + share, 0);
    // Publishers round each share, so a round can miss 100 by a few tenths.
    if (!(sum > 0) || sum > 100.5 || round.shares.some(({ share }) => !(share >= 0))) {
      return { problem: `The shares given for the ${round.name.toLowerCase()} add up to ${formatChartValue(sum, { digits: 1, unit: "%" })}, so they are not drawn.` };
    }
  }
  const inFirst = new Map(first.shares.map((row) => [row.id, row.share]));
  const finalists = [...runoff.shares].sort((a, b) => (inFirst.get(b.id) ?? 0) - (inFirst.get(a.id) ?? 0) || b.share - a.share);
  const [leader, challenger, ...others] = finalists.map(({ id }) => id);
  const order = [leader, ...others];
  const rank = ({ id, share, remainder }: RoundShare) =>
    id === challenger ? 1e6 : order.includes(id) ? order.indexOf(id) - 1e6 : remainder ? 1e3 : -share;
  const sorted = (round: Round) => [...round.shares].sort((a, b) => rank(a) - rank(b));

  const column = (round: Round): RoundSegment[] => {
    const rows = sorted(round);
    const sum = rows.reduce((total, { share }) => total + share, 0);
    const scale = 100 / Math.max(100, sum);
    let x = 0;
    const segments = rows.map((row) => {
      const x0 = x;
      x += row.share * scale;
      return { ...row, x0: round2(x0), x1: round2(x) };
    });
    // Votes the source leaves out stay in the middle: the challenger still grows from the far end.
    const last = segments[segments.length - 1];
    if (last.id === challenger) {
      last.x0 = round2(last.x0 + 100 - x);
      last.x1 = 100;
    }
    const places = { narrow: placeNames(segments, "narrow", challenger), wide: placeNames(segments, "wide", challenger), roomy: placeNames(segments, "roomy", challenger) };
    return segments.map((row) => ({ ...row, names: { narrow: places.narrow.get(row.id) ?? null, wide: places.wide.get(row.id) ?? null, roomy: places.roomy.get(row.id) ?? null } }));
  };
  const [one, two] = [column(first), column(runoff)];
  const unlisted = [first, runoff].flatMap(({ name, shares }) => {
    const share = 100 - shares.reduce((sum, row) => sum + row.share, 0);
    return share > 0.5 ? [{ round: name, share }] : [];
  });
  return {
    unlisted,
    first: one,
    runoff: two,
    bands: two.flatMap((to) => {
      const from = one.find(({ id }) => id === to.id);
      return from ? [{ id: to.id, from: [from.x0, from.x1] as [number, number], to: [to.x0, to.x1] as [number, number] }] : [];
    }),
  };
}

function placeNames(segments: readonly (RoundShare & { x0: number })[], layout: Layout, challenger: string | undefined): Map<string, NamePlace> {
  const width = LAYOUT_WIDTH[layout];
  const room = ({ name, short, share }: RoundShare) =>
    Math.max(estimateTextWidth(layout === "narrow" ? (short ?? name) : name, NAME_SIZE), estimateTextWidth(formatChartValue(share, { digits: 1, unit: "%" }), NAME_SIZE + 3));
  const places = new Map<string, NamePlace>();
  const last = segments.find(({ id }) => id === challenger);
  // Two finalists may each take half the bar and wrap in it.
  if (last) places.set(last.id, { at: 100, align: "end" });
  const end = width - (last ? Math.min(room(last), width / 2) + GAP : 0);
  let free = 0;
  segments.forEach((row, i) => {
    if (row.id === challenger) return;
    const start = Math.max(free, (row.x0 / 100) * width);
    const size = i === 0 ? Math.min(room(row), width / 2) : room(row);
    if (i > 0 && start + size > end) return;
    places.set(row.id, { at: round2((start / width) * 100), align: "start" });
    free = start + size + GAP;
  });
  return places;
}

/** The band between the two bars, for a box of 100 by 100. */
export const bandShape = ({ from, to }: RoundsLayout["bands"][number]) => `M${from[0]} 0L${to[0]} 100H${to[1]}L${from[1]} 0Z`;
