import { formatChartValue } from "@/lib/charts/format";
import type { IndicatorHistorySeries } from "@/lib/db/queries-indicators";
import { INDICATOR_HISTORY_CATALOG, indicatorObservationBreaks, type IndicatorHistoryCatalogEntry } from "@/lib/indicators/history-catalog";
import { readerReleaseLabel } from "@/lib/indicators/release-label";
import { seriesScale, type SeriesScale } from "@/lib/indicators/series-scale";
import type { ComparedPlace } from "./compared";

/** What the page sends to the browser of one stored series: what it draws and names, and nothing kept for the record. */
export interface ComparedSeries extends Pick<IndicatorHistorySeries, "sourceId" | "indicator"> {
  /**
   * One value for each year from `firstYear` on, null where the publisher has
   * none. Up to 235 years of three countries cross to the browser, and a year
   * and two names beside every value weighed more than the values.
   */
  firstYear: number;
  values: readonly (number | null)[];
  /** Publisher releases, as readers are told them. */
  releases: string[];
}

type Point = IndicatorHistorySeries["points"][number];

/** Years and values as they travel; `pointsOf` reads them back. */
export function yearRun(points: readonly Point[]): Pick<ComparedSeries, "firstYear" | "values"> {
  const byYear = new Map(points.map(({ year, value }) => [year, value]));
  const years = [...byYear.keys()];
  const firstYear = years.length > 0 ? Math.min(...years) : 0;
  return { firstYear, values: years.length > 0 ? Array.from({ length: Math.max(...years) - firstYear + 1 }, (_, i) => byYear.get(firstYear + i) ?? null) : [] };
}

/** The years with a published value, oldest first. */
const pointsOf = ({ firstYear, values }: Pick<ComparedSeries, "firstYear" | "values">): Point[] =>
  values.flatMap((value, i) => (value === null ? [] : [{ year: firstYear + i, value }]));

export const comparedSeries = (series: readonly IndicatorHistorySeries[]): ComparedSeries[] =>
  series.map(({ sourceId, indicator, points, lineage }) => ({
    sourceId,
    indicator,
    ...yearRun(points),
    releases: [...new Set(lineage.map(({ upstreamRelease }) => readerReleaseLabel(upstreamRelease)))],
  }));

export interface CountryHistory {
  place: ComparedPlace;
  series: readonly ComparedSeries[];
}

export interface HistoryPanel {
  entry: IndicatorHistoryCatalogEntry;
  scale: SeriesScale;
  /** Published values in the publisher's units, by country slug. */
  values: Readonly<Record<string, Point[]>>;
}

const seriesOf = ({ series }: CountryHistory, { sourceId, indicator }: Pick<IndicatorHistoryCatalogEntry, "sourceId" | "indicator">) =>
  series.find((candidate) => candidate.sourceId === sourceId && candidate.indicator === indicator);

/** One panel for each publisher series that at least one of the countries has. */
export function historyPanels(countries: readonly CountryHistory[]): HistoryPanel[] {
  return INDICATOR_HISTORY_CATALOG.flatMap((entry) => {
    const scale = seriesScale(entry.sourceId, entry.indicator);
    const values = Object.fromEntries(
      countries.map((country) => {
        const series = seriesOf(country, entry);
        return [country.place.slug, series ? pointsOf(series) : []];
      }),
    );
    return scale && Object.values(values).some((points) => points.length > 1) ? [{ entry, scale, values }] : [];
  });
}

export const HISTORY_SPANS = [
  { value: "25", label: "25 years" },
  { value: "50", label: "50 years" },
  { value: "all", label: "Every year" },
] as const;
export type HistorySpan = (typeof HISTORY_SPANS)[number]["value"];

/** First and last year drawn, or null when no country has a value. */
export function historyYears(panels: readonly HistoryPanel[], span: HistorySpan): [number, number] | null {
  const years = panels.flatMap(({ values }) => Object.values(values).flatMap((points) => points.map(({ year }) => year)));
  if (years.length === 0) return null;
  const last = Math.max(...years);
  const first = Math.min(...years);
  return [span === "all" ? first : Math.max(first, last - Number(span)), last];
}

/** Fewer years than this are too few to say who moved most. */
const LEAST_YEARS = 5;

/**
 * Which country moved most on the first measure, between the first and the last
 * year that every one of them has a value for: a longer series would otherwise
 * win by its length. One publisher's scale at a time, because a move on one
 * cannot be weighed against a move on another.
 */
export function historyFinding(countries: readonly CountryHistory[], panels: readonly HistoryPanel[], [from, to]: readonly [number, number]): { title: string; /** The title states a change Civica worked out. */ change: boolean } {
  const [{ entry, scale, values }] = panels;
  const own = countries.map(({ place }) => new Map(values[place.slug].filter(({ year }) => year >= from && year <= to).map(({ year, value }) => [year, value])));
  const shared = [...own[0].keys()].filter((year) => own.every((points) => points.has(year))).sort((a, b) => a - b);
  const [first, last] = [shared[0], shared[shared.length - 1]];
  const others = panels.length - 1;
  const plain = { title: `${entry.shortLabel}${others > 0 ? ` and ${others} other ${others === 1 ? "measure" : "measures"}` : ""}, year by year`, change: false };
  if (countries.length < 2 || shared.length === 0 || last - first < LEAST_YEARS) return plain;
  const size = (change: number) => Math.round(Math.abs(change) * 10 ** scale.digits);
  const moves = countries.map(({ place }, index) => ({ name: place.name, change: (own[index].get(last) as number) - (own[index].get(first) as number) }));
  const [most, next] = [...moves].sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  // Nobody moved, or two moved as far as each other in the digits shown.
  if (size(most.change) === 0 || size(most.change) === size(next.change)) return plain;
  return { title: `${most.name} changed most on ${entry.shortLabel.toLowerCase()}: ${formatChartValue(most.change, { digits: scale.digits, signed: true })} from ${first} to ${last}`, change: true };
}

export interface HistoryRecord {
  id: string;
  country: ComparedPlace;
  entry: IndicatorHistoryCatalogEntry;
  /** Years with a published value, oldest first. Empty where the publisher has none. */
  years: number[];
  breaks: number;
  releases: string[];
}

/** What each publisher holds for each country, for whoever wants to check or download it. */
export function historyRecords(countries: readonly CountryHistory[], panels: readonly HistoryPanel[]): HistoryRecord[] {
  return panels.flatMap(({ entry }) =>
    countries.map((country) => {
      const series = seriesOf(country, entry);
      const years = series ? pointsOf(series).map(({ year }) => year) : [];
      return {
        id: `${entry.sourceId}:${entry.indicator}:${country.place.slug}`,
        country: country.place,
        entry,
        years,
        breaks: indicatorObservationBreaks(years).length,
        releases: series?.releases ?? [],
      };
    }),
  );
}
