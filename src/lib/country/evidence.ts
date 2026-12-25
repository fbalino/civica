import type { YearValue } from "@/components/charts/time/years";
import { formatChartValue, joinWords, type ValueFormat } from "@/lib/charts";
import type { DataValueStatus } from "@/lib/data/value-state";

/** The five measures a country page draws: one from each publisher, on that publisher's scale. */
export const MEASURES = [
  { key: "vdem", sourceId: "vdem", indicator: "v2x_libdem", measure: "Liberal Democracy Index", publisher: "V-Dem", reading: "Higher means more liberal and democratic institutions", said: "V-Dem’s Liberal Democracy Index", format: { digits: 3 } },
  { key: "wgi", sourceId: "worldbank_wgi", indicator: "rl.est", measure: "Rule of law", publisher: "World Bank", reading: "Higher means more confidence in rules, courts and contracts", said: "The World Bank’s rule of law estimate", format: { digits: 2 } },
  { key: "fh", sourceId: "freedom_house", indicator: "fh_total_score", measure: "Freedom in the World", publisher: "Freedom House", reading: "Higher means more political rights and civil liberties", said: "Freedom House’s Freedom in the World score", format: { digits: 0 } },
  { key: "ti", sourceId: "transparency_intl", indicator: "score", measure: "Corruption Perceptions Index", publisher: "Transparency International", reading: "Higher means less corruption as experts and business see it", said: "Transparency International’s corruption perceptions score", format: { digits: 0 } },
  { key: "undp", sourceId: "undp_hdi", indicator: "hdi", measure: "Human Development Index", publisher: "UNDP", reading: "Higher means longer lives, more schooling and more income", said: "UNDP’s Human Development Index", format: { digits: 3 } },
] as const satisfies readonly { key: string; sourceId: string; indicator: string; measure: string; publisher: string; reading: string; said: string; format: ValueFormat }[];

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
  /** The measure as a sentence starts with it. */
  said: string;
  format: ValueFormat;
  range: readonly [number, number];
  values: YearValue[];
  /** The interval was published with another edition's figure for the same year. */
  intervalOfOtherEdition: boolean;
  /** How wide the publisher's interval is, drawn or not. An interval of another edition still says how sure its figures are. */
  intervalWidth: number;
}

/** The recorded series, whole. A measure without one is left out here and named by the page. */
export function measureSeries(history: readonly HistorySeries[], intervals: { year: number; rows: readonly IntervalRow[] } | null): MeasureSeries[] {
  return MEASURES.flatMap(({ key, sourceId, indicator, measure, publisher, reading, said, format }) => {
    const series = history.find((each) => each.sourceId === sourceId && each.indicator === indicator);
    if (!series || series.points.length === 0) return [];
    const held = new Map<number, YearValue>(series.availability.filter(({ status }) => status !== "disputed").map(({ year }) => [year, { year, value: null }]));
    for (const { year, value } of series.points) held.set(year, { year, value });
    const row = intervals?.rows.find((each) => each.sourceId === sourceId && each.indicatorId === indicator);
    const point = intervals ? held.get(intervals.year) : undefined;
    let intervalOfOtherEdition = false;
    const intervalWidth = row && row.uncertaintyLower !== null && row.uncertaintyUpper !== null ? row.uncertaintyUpper - row.uncertaintyLower : 0;
    if (intervals && row && row.value !== null && row.uncertaintyLower !== null && row.uncertaintyUpper !== null && point && point.value !== null) {
      // Only around the figure it belongs to: within 1% of the scale, which is a later revision of the same year.
      const apart = Math.abs(point.value - row.value) / (series.nativeMax - series.nativeMin);
      if (apart <= 0.01 && point.value >= row.uncertaintyLower && point.value <= row.uncertaintyUpper) {
        held.set(point.year, { ...point, low: row.uncertaintyLower, high: row.uncertaintyUpper });
        intervalOfOtherEdition = apart > 1e-6;
      }
    }
    return [{ key, measure, publisher, reading, said, format, range: [series.nativeMin, series.nativeMax] as const, values: [...held.values()].sort((a, b) => a.year - b.year), intervalOfOtherEdition, intervalWidth }];
  });
}

const observed = ({ values }: MeasureSeries) => values.filter((point): point is YearValue & { value: number } => point.value !== null);
const printed = ({ format }: MeasureSeries, value: number) => formatChartValue(value, format);

const NUMBERS = ["none", "one", "two", "three", "four", "five"];
const SPAN = 10;
/** A smaller step than this share of a scale is no finding. */
const SMALL = 0.02;

interface Change {
  series: MeasureSeries;
  from: { year: number; value: number };
  to: { year: number; value: number };
  /** Wider than the publisher's own interval, where it gives one, and than a fiftieth of the scale. */
  clear: boolean;
}

function changeOver(series: MeasureSeries): Change | null {
  const points = observed(series);
  const to = points.at(-1);
  const from = to && points.find(({ year }) => year === to.year - SPAN);
  if (!to || !from) return null;
  // Two intervals as wide as the publisher's would still overlap after a smaller step.
  const step = Math.abs(to.value - from.value);
  return { series, from, to, clear: step >= SMALL * (series.range[1] - series.range[0]) && step > series.intervalWidth && printed(series, from.value) !== printed(series, to.value) };
}

/**
 * What the first measure in the page's own order with a clear change did over
 * its last ten years. Measures are never ranked against each other or counted
 * together: they do not share a scale.
 */
export function tenYearFinding(series: readonly MeasureSeries[]): { title: string; rest: string | null } | null {
  const changes = series.map(changeOver).filter((change) => change !== null);
  if (changes.length === 0) return null;
  const moved = changes.filter(({ clear }) => clear);
  const still = changes.length - moved.length;
  const stood = (count: number, of: string) => `${count === 1 ? `One of ${of}` : `${NUMBERS[count].charAt(0).toUpperCase()}${NUMBERS[count].slice(1)} of ${of}`} moved no more than its publisher’s interval, or than 2% of its scale.`;
  if (moved.length === 0) return { title: changes.length === 1 ? "The one measure with ten years on record barely moved in that time" : `None of ${NUMBERS[changes.length]} measures moved clearly in ten years`, rest: "A change no wider than the publisher’s interval, or than 2% of the scale, is not called one." };
  const [{ series: first, from, to }] = moved;
  return {
    title: `${first.said} ${to.value > from.value ? "rose" : "fell"} from ${printed(first, from.value)} to ${printed(first, to.value)} between ${from.year} and ${to.year}`,
    rest: still > 0 && changes.length > 1 ? stood(still, `the ${NUMBERS[changes.length]} measures`) : null,
  };
}

/** "V-Dem 0.790 (2025), World Bank 0.95 (2024)". */
export const latestValues = (series: readonly MeasureSeries[]): string =>
  joinWords(series.map((each) => {
    const last = observed(each).at(-1)!;
    return `${each.publisher} ${printed(each, last.value)} (${last.year})`;
  }));

/** What a long line did. A range narrower than this share of the scale has no lowest and highest worth naming. */
const NARROW = 0.1;

/** The span of a long line and where it was lowest and highest. Null for a short one. */
export function longView(series: MeasureSeries): { finding: string; from: number; to: number; named: boolean } | null {
  const points = observed(series);
  if (points.length === 0) return null;
  const [from, to] = [points[0].year, points.at(-1)!.year];
  const pick = (better: (a: number, b: number) => boolean) => points.reduce((best, point) => (better(point.value, best.value) ? point : best));
  const [low, high] = [pick((a, b) => a < b), pick((a, b) => a > b)];
  if (high.value - low.value < NARROW * (series.range[1] - series.range[0])) {
    const [least, most] = [printed(series, low.value), printed(series, high.value)];
    return { finding: least === most ? `V-Dem’s index stood at ${most} from ${from} to ${to}` : `V-Dem’s index stayed between ${least} and ${most} from ${from} to ${to}`, from, to, named: false };
  }
  if (points.length < 40) return null;
  const at = (point: { year: number; value: number }) => `${printed(series, point.value)} in ${point.year}`;
  return { finding: low.year < high.year ? `V-Dem’s index was lowest at ${at(low)} and highest at ${at(high)}` : `V-Dem’s index was highest at ${at(high)} and lowest at ${at(low)}`, from, to, named: true };
}
