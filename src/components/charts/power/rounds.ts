import { estimateTextWidth, formatChartValue, round2, spreadLabels } from "@/lib/charts";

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

export interface RoundSegment extends RoundShare {
  /** Edges in plot units from the top. */
  y0: number;
  y1: number;
  /** Centre of the label, in pixels from the top. */
  labelAt: number;
}

export interface RoundsLayout {
  height: number;
  first: RoundSegment[];
  runoff: RoundSegment[];
  /** Candidates of both rounds, with the edges their band joins. */
  bands: { id: string; from: [number, number]; to: [number, number] }[];
  /** Rounds whose shares fall short of 100, with the part the source leaves out. */
  unlisted: { round: string; share: number }[];
}

const MIN_HEIGHT = 300;
const LINE = 16;
/** Room a name has beside its column in each layout, in pixels. Mirrored by `--rounds-names` in power.css. */
const NAME_ROOM = { narrow: 76, wide: 140 } as const;

/**
 * Two stacked columns on one scale of 0 to 100. The two leading finalists grow
 * from opposite ends, so whoever crosses the middle of the runoff column has
 * more than half. Eliminated candidates sit between them, where they were.
 *
 * Every candidate gets a label at its own size: a sliver keeps its share, and
 * the drawing grows taller when there are many.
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

  const lines = (text: string, room: number) => Math.ceil(estimateTextWidth(text) / room);
  const size = ({ name, short }: RoundShare) =>
    LINE * (1 + Math.max(lines(short ?? name, NAME_ROOM.narrow), lines(name, NAME_ROOM.wide))) + 4;
  const needed = (round: Round) => round.shares.reduce((sum, row) => sum + size(row), 0);
  const height = Math.max(MIN_HEIGHT, needed(first), needed(runoff));

  const column = (round: Round): RoundSegment[] => {
    const rows = sorted(round);
    const sum = rows.reduce((total, { share }) => total + share, 0);
    const scale = 100 / Math.max(100, sum);
    let y = 0;
    const segments = rows.map((row) => {
      const y0 = y;
      y += row.share * scale;
      return { ...row, y0: round2(y0), y1: round2(y) };
    });
    // Votes the source leaves out stay in the middle: the challenger still grows from the far end.
    const last = segments[segments.length - 1];
    if (last.id === challenger) {
      const shift = 100 - y;
      last.y0 = round2(last.y0 + shift);
      last.y1 = 100;
    }
    const centres = spreadLabels(segments.map((row) => ({ key: row.id, at: ((row.y0 + row.y1) / 200) * height, size: size(row) })), height);
    return segments.map((row) => ({ ...row, labelAt: centres.get(row.id) as number }));
  };
  const [one, two] = [column(first), column(runoff)];
  const unlisted = [first, runoff].flatMap(({ name, shares }) => {
    const share = 100 - shares.reduce((sum, row) => sum + row.share, 0);
    return share > 0.5 ? [{ round: name, share }] : [];
  });
  return {
    height,
    unlisted,
    first: one,
    runoff: two,
    bands: two.flatMap((to) => {
      const from = one.find(({ id }) => id === to.id);
      return from ? [{ id: to.id, from: [from.y0, from.y1] as [number, number], to: [to.y0, to.y1] as [number, number] }] : [];
    }),
  };
}

/** The band between two columns, for a box of 100 by 100. */
export const bandShape = ({ from, to }: RoundsLayout["bands"][number]) =>
  `M0 ${from[0]}C50 ${from[0]} 50 ${to[0]} 100 ${to[0]}V${to[1]}C50 ${to[1]} 50 ${from[1]} 0 ${from[1]}Z`;
