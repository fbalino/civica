import { formatChartValue } from "@/lib/charts/format";
import type { IndicatorHistorySeries } from "@/lib/db/queries-indicators";
import { INDICATOR_HISTORY_CATALOG, indicatorObservationBreaks, type IndicatorHistoryCatalogEntry } from "@/lib/indicators/history-catalog";
import { readerReleaseLabel } from "@/lib/indicators/release-label";
import { seriesScale, type SeriesScale } from "@/lib/indicators/series-scale";
import type { ComparedPlace } from "./compared";

export interface CountryHistory {
  place: ComparedPlace;
  series: readonly IndicatorHistorySeries[];
}

export interface HistoryPanel {
  entry: IndicatorHistoryCatalogEntry;
  scale: SeriesScale;
  /** Published values in the publisher's units, by country slug. */
  values: Readonly<Record<string, IndicatorHistorySeries["points"]>>;
}

const seriesOf = ({ series }: CountryHistory, { sourceId, indicator }: Pick<IndicatorHistoryCatalogEntry, "sourceId" | "indicator">) =>
  series.find((candidate) => candidate.sourceId === sourceId && candidate.indicator === indicator);

/** One panel for each publisher series that at least one of the countries has. */
export function historyPanels(countries: readonly CountryHistory[]): HistoryPanel[] {
  return INDICATOR_HISTORY_CATALOG.flatMap((entry) => {
    const scale = seriesScale(entry.sourceId, entry.indicator);
    const values = Object.fromEntries(countries.map((country) => [country.place.slug, seriesOf(country, entry)?.points ?? []]));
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

/**
 * Which country moved most on the first measure over the years drawn. One
 * publisher's scale at a time: a move on one cannot be weighed against a move
 * on another.
 */
export function historyFinding(countries: readonly CountryHistory[], panels: readonly HistoryPanel[], [from, to]: readonly [number, number]): { title: string; /** The title states a change Civica worked out. */ change: boolean } {
  const [{ entry, scale, values }] = panels;
  const moves = countries.flatMap(({ place }) => {
    const points = values[place.slug].filter(({ year }) => year >= from && year <= to);
    if (points.length < 2) return [];
    const [first, last] = [points[0], points[points.length - 1]];
    return [{ name: place.name, since: first.year, change: last.value - first.value }];
  });
  const most = [...moves].sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];
  const what = entry.shortLabel.toLowerCase();
  if (!most || moves.length < 2 || Math.abs(most.change) < 10 ** -scale.digits) {
    const others = panels.length - 1;
    return { title: `${entry.shortLabel}${others > 0 ? ` and ${others} other ${others === 1 ? "measure" : "measures"}` : ""}, year by year`, change: false };
  }
  return { title: `${most.name} moved most on ${what}: ${formatChartValue(most.change, { digits: scale.digits, signed: true })} since ${most.since}`, change: true };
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
      const years = series?.points.map(({ year }) => year) ?? [];
      return {
        id: `${entry.sourceId}:${entry.indicator}:${country.place.slug}`,
        country: country.place,
        entry,
        years,
        breaks: indicatorObservationBreaks(years).length,
        releases: [...new Set(series?.lineage.map(({ upstreamRelease }) => readerReleaseLabel(upstreamRelease)) ?? [])],
      };
    }),
  );
}
