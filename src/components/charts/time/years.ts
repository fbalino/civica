/**
 * Arithmetic behind the year panels: which years are drawn, which are missing
 * and where names go. Pure, so it can be tested without a browser.
 */
import { CHART_TEXT, estimateTextWidth, round2, spreadLabels } from "@/lib/charts";

export interface YearValue {
  year: number;
  /** null: the publisher lists the year without a value. */
  value: number | null;
  /** The publisher's own interval for this year, where Civica holds one. */
  low?: number;
  high?: number;
}

export type Observed = YearValue & { value: number };

/** Rows that carry a value inside the window, oldest first. */
export function observedIn(points: readonly YearValue[], [from, to]: readonly [number, number]): Observed[] {
  return points
    .filter((point): point is Observed => point.value !== null && point.year >= from && point.year <= to)
    .sort((a, b) => a.year - b.year);
}

/** First and last observed year across every series, or null when nothing is observed. */
export function yearWindow(series: readonly (readonly YearValue[])[]): [number, number] | null {
  const years = series.flatMap((points) => points.filter(({ value }) => value !== null).map(({ year }) => year));
  if (years.length === 0) return null;
  const [first, last] = [Math.min(...years), Math.max(...years)];
  return first === last ? [first - 1, last] : [first, last];
}

/** Years without a value between two observed ones that lie further apart than the publisher's cadence. */
export function missingYears(observed: readonly Observed[], cadence: number): number[] {
  return observed.slice(1).flatMap(({ year }, i) => {
    const previous = observed[i].year;
    return year - previous <= cadence ? [] : Array.from({ length: year - previous - 1 }, (_, k) => previous + 1 + k);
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
  const words = runs.flatMap(([from, to]) => (from === to ? [`${from}`] : to === from + 1 ? [`${from}`, `${to}`] : [`${from} to ${to}`]));
  return joinWords(words);
}

export function joinWords(words: readonly string[]): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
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
    size: Math.max(1, Math.ceil((estimateTextWidth(label, 13) * 1.1) / options.width)) * CHART_TEXT.line + 2,
  }));
  const height = Math.max(options.height, sized.reduce((sum, { size }) => sum + size, 0));
  return { height, centres: spreadLabels(sized.map(({ key, y, size }) => ({ key, size, at: round2((y / 100) * height) })), height) };
}
