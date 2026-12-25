import type { YearValue } from "@/components/charts/time/years";
import { formatChartValue, joinWords, type ValueFormat } from "@/lib/charts";
import type { DataValueStatus } from "@/lib/data/value-state";

/** The five measures a country page draws: one from each publisher, on that publisher's scale. */
export const MEASURES = [
  { key: "vdem", sourceId: "vdem", indicator: "v2x_libdem", measure: "Liberal Democracy Index", publisher: "V-Dem", reading: "Higher means more liberal and democratic institutions", format: { digits: 2 } },
  { key: "wgi", sourceId: "worldbank_wgi", indicator: "rl.est", measure: "Rule of law", publisher: "World Bank", reading: "Higher means more confidence in rules, courts and contracts", format: { digits: 2 } },
  { key: "fh", sourceId: "freedom_house", indicator: "fh_total_score", measure: "Freedom in the World", publisher: "Freedom House", reading: "Higher means more political rights and civil liberties", format: { digits: 0 } },
  { key: "ti", sourceId: "transparency_intl", indicator: "score", measure: "Corruption Perceptions Index", publisher: "Transparency International", reading: "Higher means less corruption as experts and business see it", format: { digits: 0 } },
  { key: "undp", sourceId: "undp_hdi", indicator: "hdi", measure: "Human Development Index", publisher: "UNDP", reading: "Higher means longer lives, more schooling and more income", format: { digits: 3 } },
] as const satisfies readonly { key: string; sourceId: string; indicator: string; measure: string; publisher: string; reading: string; format: ValueFormat }[];

export type MeasureKey = (typeof MEASURES)[number]["key"];

interface HistorySeries {
  sourceId: string;
  indicator: string;
  nativeMin: number;
  nativeMax: number;
  points: readonly { year: number; value: number }[];
  availability: readonly { year: number; status: DataValueStatus }[];
}

/** A publisher's own interval for one year, from the release that carries intervals. */
interface IntervalRow {
  sourceId: string;
  indicatorId: string;
  value: number | null;
  uncertaintyLower: number | null;
  uncertaintyUpper: number | null;
}

export interface MeasureSeries {
  key: MeasureKey;
  measure: string;
  publisher: string;
  reading: string;
  format: ValueFormat;
  range: readonly [number, number];
  values: YearValue[];
  /** The interval was published with another edition's figure for the same year. */
  intervalOfOtherEdition: boolean;
}

/** The recorded series, whole. A measure without one is left out here and named by the page. */
export function measureSeries(history: readonly HistorySeries[], intervals: { year: number; rows: readonly IntervalRow[] } | null): MeasureSeries[] {
  return MEASURES.flatMap(({ key, sourceId, indicator, measure, publisher, reading, format }) => {
    const series = history.find((each) => each.sourceId === sourceId && each.indicator === indicator);
    if (!series || series.points.length === 0) return [];
    const held = new Map<number, YearValue>(series.availability.filter(({ status }) => status !== "disputed").map(({ year }) => [year, { year, value: null }]));
    for (const { year, value } of series.points) held.set(year, { year, value });
    const row = intervals?.rows.find((each) => each.sourceId === sourceId && each.indicatorId === indicator);
    const point = intervals ? held.get(intervals.year) : undefined;
    let intervalOfOtherEdition = false;
    if (intervals && row && row.value !== null && row.uncertaintyLower !== null && row.uncertaintyUpper !== null && point && point.value !== null) {
      // Only around the figure it belongs to: within 1% of the scale, which is a later revision of the same year.
      const apart = Math.abs(point.value - row.value) / (series.nativeMax - series.nativeMin);
      if (apart <= 0.01 && point.value >= row.uncertaintyLower && point.value <= row.uncertaintyUpper) {
        held.set(point.year, { ...point, low: row.uncertaintyLower, high: row.uncertaintyUpper });
        intervalOfOtherEdition = apart > 1e-6;
      }
    }
    return [{ key, measure, publisher, reading, format, range: [series.nativeMin, series.nativeMax] as const, values: [...held.values()].sort((a, b) => a.year - b.year), intervalOfOtherEdition }];
  });
}

const observed = ({ values }: MeasureSeries) => values.filter((point): point is YearValue & { value: number } => point.value !== null);
const printed = ({ format }: MeasureSeries, value: number) => formatChartValue(value, format);

const NUMBERS = ["None", "One", "Two", "Three", "Four", "Five"];
const SPAN = 10;

/**
 * What the lines did over the last ten years of each, counted after rounding
 * to the figure a reader sees. It says higher or lower and stops there.
 */
export function tenYearFinding(series: readonly MeasureSeries[]): string | null {
  const steps = series.flatMap((each) => {
    const points = observed(each);
    const last = points.at(-1);
    const then = last && points.find(({ year }) => year === last.year - SPAN);
    if (!last || !then) return [];
    const [a, b] = [printed(each, then.value), printed(each, last.value)];
    return [a === b ? "same" : last.value > then.value ? "higher" : "lower"];
  });
  if (steps.length === 0) return null;
  const count = (step: string) => steps.filter((each) => each === step).length;
  const parts = [["higher", count("higher")], ["lower", count("lower")], ["the same", count("same")]] as const;
  const shown = parts.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const all = steps.length;
  const [first, ...rest] = shown;
  if (rest.length === 0) return all === 1 ? `The one measure with ten years on record is ${first[0]}${first[0] === "the same" ? " as" : " than"} ten years earlier` : `${all === 2 ? "Both" : `All ${NUMBERS[all].toLowerCase()}`} measures are ${first[0]}${first[0] === "the same" ? " as" : " than"} ten years earlier`;
  return `${NUMBERS[first[1]]} of ${NUMBERS[all].toLowerCase()} measures ${first[1] === 1 ? "is" : "are"} ${first[0]}${first[0] === "the same" ? " as" : " than"} ten years earlier, ${joinWords(rest.map(([word, n]) => `${NUMBERS[n].toLowerCase()} ${n === 1 ? "is" : "are"} ${word}`))}`;
}

/** "V-Dem 0.79 (2025), World Bank 0.95 (2024)". */
export const latestValues = (series: readonly MeasureSeries[]): string =>
  joinWords(series.map((each) => {
    const last = observed(each).at(-1)!;
    return `${each.publisher} ${printed(each, last.value)} (${last.year})`;
  }));

/** Where a long line was lowest and highest. Null for a short one, or one that never moved. */
export function extremes(series: MeasureSeries): { finding: string; from: number; to: number } | null {
  const points = observed(series);
  if (points.length < 40) return null;
  const pick = (better: (a: number, b: number) => boolean) => points.reduce((best, point) => (better(point.value, best.value) ? point : best));
  const [low, high] = [pick((a, b) => a < b), pick((a, b) => a > b)];
  if (printed(series, low.value) === printed(series, high.value)) return null;
  const at = (point: { year: number; value: number }) => `${printed(series, point.value)} in ${point.year}`;
  const first = points[0];
  return {
    finding: low.year < high.year ? `V-Dem’s index was lowest at ${at(low)} and highest at ${at(high)}` : `V-Dem’s index was highest at ${at(high)} and lowest at ${at(low)}`,
    from: first.year,
    to: points.at(-1)!.year,
  };
}
