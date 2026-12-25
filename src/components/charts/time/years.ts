/**
 * Arithmetic behind the year panels: which years are drawn, which are missing
 * and where names go. Pure, so it can be tested without a browser.
 */
import { CHART_TEXT, estimateTextWidth, joinWords, round2, spreadLabels } from "@/lib/charts";

export interface YearValue {
  year: number;
  /** null: the publisher lists the year without a value. */
  value: number | null;
  /** The publisher's own interval for this year, where Civica holds one. */
  low?: number;
  high?: number;
}

export type Observed = YearValue & { value: number };

export const isObserved = (point: YearValue): point is Observed => point.value !== null;

/** Every row inside the window, oldest first. Years without a value stay in, so that a line can stop at them. */
export function rowsIn(points: readonly YearValue[], [from, to]: readonly [number, number]): YearValue[] {
  return points.filter(({ year }) => year >= from && year <= to).sort((a, b) => a.year - b.year);
}

/** First and last observed year across every series, or null when nothing is observed. */
export function yearWindow(series: readonly (readonly YearValue[])[]): [number, number] | null {
  const years = series.flatMap((points) => points.filter(isObserved).map(({ year }) => year));
  if (years.length === 0) return null;
  const [first, last] = [Math.min(...years), Math.max(...years)];
  return first === last ? [first - 1, last] : [first, last];
}

/**
 * Years between two observed ones that have no value: those the publisher
 * lists empty, and those skipped where the step is longer than its cadence.
 */
export function missingYears(rows: readonly YearValue[], cadence: number): number[] {
  const observed = rows.filter(isObserved);
  const empty = new Set(rows.filter((row) => !isObserved(row)).map(({ year }) => year));
  return observed.slice(1).flatMap(({ year }, i) => {
    const between = Array.from({ length: year - observed[i].year - 1 }, (_, k) => observed[i].year + 1 + k);
    return year - observed[i].year > cadence ? between : between.filter((candidate) => empty.has(candidate));
  });
}

/** [1997, 1999, 2000, 2001] as "1997 and 1999 to 2001". */
export function yearList(years: readonly number[]): string {
  const runs: [number, number][] = [];
  for (const year of [...years].sort((a, b) => a - b)) {
    const run = runs[runs.length - 1];
    if (run && year === run[1] + 1) run[1] = year;
    else runs.push([year, year]);
  }
  return joinWords(runs.flatMap(([from, to]) => (from === to ? [`${from}`] : to === from + 1 ? [`${from}`, `${to}`] : [`${from} to ${to}`])));
}

export interface NameRow {
  key: string;
  label: string;
  /** Where its line ends, in plot units. */
  y: number;
}

/**
 * Pixel centres for names set beside the ends of their lines, and the plot
 * height that holds them. Names may wrap at `width`.
 */
export function placeNames(rows: readonly NameRow[], options: { height: number; width: number }) {
  const sized = rows.map(({ key, label, y }) => ({
    key,
    y,
    size: Math.max(1, Math.ceil((estimateTextWidth(label, 13) * 1.05) / options.width)) * CHART_TEXT.line + 2,
  }));
  const height = Math.max(options.height, sized.reduce((sum, { size }) => sum + size, 0));
  return { height, centres: spreadLabels(sized.map(({ key, y, size }) => ({ key, size, at: round2((y / 100) * height) })), height) };
}
