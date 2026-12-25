import {
  INDICATOR_HISTORY_CATALOG,
  type IndicatorHistoryCatalogEntry,
} from "@/lib/indicators/history-catalog";

export interface GovernanceChangeSeries extends IndicatorHistoryCatalogEntry {
  slug: string;
}

const SERIES_SLUGS: Array<[slug: string, key: string]> = [
  ["liberal-democracy", "vdem:v2x_libdem"],
  ["rule-of-law", "worldbank_wgi:rl.est"],
  ["freedom-and-rights", "freedom_house:fh_total_score"],
  ["corruption-perceptions", "transparency_intl:score"],
];

/** The publisher series the explorer covers; the first is the default. */
export const GOVERNANCE_CHANGE_SERIES: readonly GovernanceChangeSeries[] =
  SERIES_SLUGS.map(([slug, key]) => {
    const entry = INDICATOR_HISTORY_CATALOG.find(
      ({ sourceId, indicator }) => `${sourceId}:${indicator}` === key,
    );
    if (!entry) throw new Error(`Unknown governance-change series: ${key}`);
    return { ...entry, slug };
  });

export const DEFAULT_GOVERNANCE_CHANGE_SERIES = GOVERNANCE_CHANGE_SERIES[0];

export function governanceChangeSeries(
  slug: string,
): GovernanceChangeSeries | null {
  return GOVERNANCE_CHANGE_SERIES.find((entry) => entry.slug === slug) ?? null;
}

/** The default series is the explorer's own address. */
export function governanceChangePath(series: { slug: string }): string {
  return series.slug === DEFAULT_GOVERNANCE_CHANGE_SERIES.slug
    ? "/governance-change"
    : `/governance-change/${series.slug}`;
}
