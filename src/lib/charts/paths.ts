import { round2 } from "./measure";

type XPosition = (value: number) => number;
type YPosition = (value: number) => number;

interface GapRule {
  /**
   * Longest step in x units that still counts as consecutive. Give the
   * publisher's cadence (1 for an annual series) so that a skipped year breaks
   * the line even when the source has no row for it.
   */
  maxStep: number;
}

export interface LinePathOptions<Row> extends GapRule {
  x: (row: Row) => number;
  /** null where the publisher has no value. It is never bridged. */
  y: (row: Row) => number | null;
  xScale: XPosition;
  yScale: YPosition;
}

export interface LinePoint<Row> {
  row: Row;
  x: number;
  y: number;
  /** No consecutive neighbour, so no line reaches it: draw a dot. */
  alone: boolean;
}

export interface LinePath<Row> {
  /** Path data in plot units, one subpath per unbroken run. */
  d: string;
  points: LinePoint<Row>[];
}

function runsOf<Row>(rows: readonly Row[], x: (row: Row) => number, has: (row: Row) => boolean, maxStep: number): Row[][] {
  const runs: Row[][] = [];
  let previous: number | null = null;
  for (const row of [...rows].sort((a, b) => x(a) - x(b))) {
    if (!has(row)) {
      previous = null;
      continue;
    }
    if (previous === null || x(row) - previous > maxStep) runs.push([]);
    runs[runs.length - 1].push(row);
    previous = x(row);
  }
  return runs;
}

const command = (letter: "M" | "L", x: number, y: number) => `${letter}${x} ${y}`;

/** A line that stops where the data stops. */
export function linePath<Row>(rows: readonly Row[], options: LinePathOptions<Row>): LinePath<Row> {
  const { x, y, xScale, yScale, maxStep } = options;
  const runs = runsOf(rows, x, (row) => y(row) !== null, maxStep).map((run) =>
    run.map((row) => ({ row, x: round2(xScale(x(row))), y: round2(yScale(y(row) as number)), alone: run.length === 1 })),
  );
  return {
    d: runs
      .filter((run) => run.length > 1)
      .map((run) => run.map((point, i) => command(i === 0 ? "M" : "L", point.x, point.y)).join(""))
      .join(""),
    points: runs.flat(),
  };
}

export interface BandPathOptions<Row> extends GapRule {
  x: (row: Row) => number;
  low: (row: Row) => number | null;
  high: (row: Row) => number | null;
  xScale: XPosition;
  yScale: YPosition;
}

/** The area between a published lower and upper bound, broken at the same gaps as its line. */
export function bandPath<Row>(rows: readonly Row[], options: BandPathOptions<Row>): string {
  const { x, low, high, xScale, yScale, maxStep } = options;
  return runsOf(rows, x, (row) => low(row) !== null && high(row) !== null, maxStep)
    .filter((run) => run.length > 1)
    .map((run) => {
      const edge = (row: Row, value: number | null) => `${round2(xScale(x(row)))} ${round2(yScale(value as number))}`;
      const top = run.map((row) => edge(row, high(row)));
      const bottom = [...run].reverse().map((row) => edge(row, low(row)));
      return `M${[...top, ...bottom].join("L")}Z`;
    })
    .join("");
}
