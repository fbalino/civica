/**
 * The measures of /rankings: what each is, how it is printed and drawn, and
 * the sentence its distribution opens with. The values and their sources come
 * from `src/lib/db/queries-rankings.ts`, which owns the ids.
 */
import { formatChartValue, type ValueFormat } from "@/lib/charts/format";
import { formatPopulation } from "@/lib/i18n/presentation";
import { joinWords } from "@/lib/charts/words";
import type { RankingCountryRow } from "@/lib/db/queries-rankings";
import { sourceLabel } from "@/lib/data/sources";

export interface RankingMeasure {
  id: string;
  label: string;
  /** Under the column's name. */
  unit: string;
  /** The measure with its unit, as an axis says it. */
  axis: string;
  /** One sentence for someone who has never met it. */
  about: string;
  format: ValueFormat;
  /** Set before the number: "$". */
  prefix?: string;
  /** Set after it in a sentence, on the same line: " km²". */
  suffix?: string;
  /** Where the bars and the axis end. Left out, at the largest value. */
  full?: number;
  /** Amounts from thousands to billions, drawn in powers of ten. */
  powers?: boolean;
}

export const RANKING_MEASURES: readonly RankingMeasure[] = [
  { id: "population", label: "Population", unit: "people", axis: "People", about: "Everyone who lives in the country.", format: { compact: true, maxDigits: 1 }, powers: true },
  { id: "gdp_ppp", label: "GDP", unit: "2021 US dollars, PPP", axis: "2021 US dollars at purchasing power parity", about: "The value of everything a country produces in a year, in dollars that buy the same amount everywhere. The Factbook counts in dollars of 2021, and for a few countries in dollars of 2015 or 2017.", format: { compact: true, maxDigits: 1 }, prefix: "$", powers: true },
  { id: "gdp_per_capita_ppp", label: "GDP per person", unit: "2021 US dollars, PPP", axis: "2021 US dollars per person at purchasing power parity", about: "The same value shared out over the population, in the same dollars. It is an average, not what a person earns.", format: { digits: 0 }, prefix: "$", powers: true },
  { id: "total_area", label: "Area", unit: "km²", axis: "Square kilometers", about: "Land and inland water together.", format: { maxDigits: 0 }, suffix: "\u00a0km²", powers: true },
  { id: "hdi_score", label: "Human development", unit: "index, 0 to 1", axis: "Human Development Index, 0 to 1", about: "The United Nations combines life expectancy, schooling, and income per person into one number.", format: { digits: 3 }, full: 1 },
  { id: "life_expectancy", label: "Life expectancy", unit: "years", axis: "Years at birth", about: "How long someone born now would live if death rates stayed as they are.", format: { digits: 1 } },
  { id: "literacy_rate", label: "Literacy", unit: "% of adults", axis: "Adults who can read and write, %", about: "Adults who can read and write a short statement about their life. Countries set the test and the year differently.", format: { digits: 1, unit: "%" }, full: 100 },
  { id: "median_age", label: "Median age", unit: "years", axis: "Years", about: "Half of the population is younger than this, half is older.", format: { digits: 1 } },
];

export const DEFAULT_RANKING_MEASURE = RANKING_MEASURES[0];

export const rankingMeasure = (id: string | null): RankingMeasure => RANKING_MEASURES.find((measure) => measure.id === id) ?? DEFAULT_RANKING_MEASURE;

export interface MeasuredCountry {
  key: string;
  name: string;
  value: number;
}

export const measured = (rows: readonly RankingCountryRow[], id: string): MeasuredCountry[] =>
  rows.flatMap(({ slug, name, metrics }) => (metrics[id] ? [{ key: slug, name, value: metrics[id].value }] : []));

/** A figure as the table prints it: "$14.2T". Sources round amounts to whole units, so a stored zero is less than one. */
export const printed = ({ id, prefix = "", format, powers }: RankingMeasure, value: number) => (id === "population" && value > 0 ? formatPopulation(value) : powers && value <= 0 ? `under ${prefix}1` : `${prefix}${formatChartValue(value, format)}`);

const WORDS = [
  { from: 1e12, word: "trillion" },
  { from: 1e9, word: "billion" },
  { from: 1e6, word: "million" },
] as const;

/** The same in a sentence: "$14.2 trillion", and small amounts in full. */
export function inWords(measure: RankingMeasure, value: number): string {
  if (!measure.powers) return printed(measure, value);
  const size = WORDS.find(({ from }) => value >= from);
  const { prefix = "", suffix = "" } = measure;
  if (value <= 0) return `under ${prefix}1${suffix}`;
  return size ? `${prefix}${formatChartValue(value / size.from, { maxDigits: 1 })} ${size.word}${suffix}` : `${prefix}${formatChartValue(value, { maxDigits: 0 })}${suffix}`;
}

/** Where a country stands: "131st of 194 from the largest". Equal figures share a place. */
export function placeOf(countries: readonly MeasuredCountry[], key: string): { place: number; of: number; value: number } | null {
  const own = countries.find((country) => country.key === key);
  return own ? { place: countries.filter(({ value }) => value > own.value).length + 1, of: countries.length, value: own.value } : null;
}

/** "Population runs from 1,000 in Vatican City to 1.4 billion in India": the two ends, and nobody called best or worst. */
export function rankingFinding(measure: RankingMeasure, countries: readonly MeasuredCountry[]): string {
  if (countries.length === 0) return `${measure.label}: no figures`;
  // An amount rounded down to nothing is not where the measure begins.
  const sized = measure.powers ? countries.filter(({ value }) => value > 0) : countries;
  const values = (sized.length > 0 ? sized : countries).map(({ value }) => value);
  const end = (value: number) => {
    const names = countries.filter((country) => country.value === value).map(({ name }) => name).sort();
    const who = names.length > 2 ? `${names[0]} and ${names.length - 1} others` : joinWords(names);
    return `${inWords(measure, value)} in ${who}`;
  };
  return `${measure.label} runs from ${end(Math.min(...values))} to ${end(Math.max(...values))}`;
}

export interface MeasureSource {
  source: string;
  label: string;
  /** Newest retrieval among the cells from this source. */
  retrievedAt: string | null;
  countries: number;
}

/**
 * Who the figures of a measure come from, the one behind most of them first.
 * More than one means that the column is not one publisher's order, and the
 * page says so.
 */
export function measureSources(rows: readonly RankingCountryRow[], id: string): MeasureSource[] {
  const bySource = new Map<string, MeasureSource>();
  for (const { metrics } of rows) {
    const cell = metrics[id];
    if (!cell) continue;
    const entry = bySource.get(cell.source) ?? { source: cell.source, label: sourceLabel(cell.source), retrievedAt: null, countries: 0 };
    entry.countries += 1;
    if (cell.retrievedAt && (!entry.retrievedAt || cell.retrievedAt > entry.retrievedAt)) entry.retrievedAt = cell.retrievedAt;
    bySource.set(cell.source, entry);
  }
  return [...bySource.values()].sort((a, b) => b.countries - a.countries || (a.source < b.source ? -1 : 1));
}
