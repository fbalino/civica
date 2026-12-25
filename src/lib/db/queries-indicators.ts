import { eq, asc } from "drizzle-orm";
import { parseDataValueStatus } from "@/lib/data/value-state";
import { isBorrowed } from "@/lib/indicators/borrowed-years";
import { db } from "./index";
import { getJurisdictionRow } from "./queries-jurisdictions";
import { indicatorHistory } from "./schema";

/**
 * Long-run indicator history for a country — every year of every source
 * indicator in `indicator_history` for the given slug, grouped by dimension.
 *
 * Backs the multi-series `<IndicatorTrendChart>` on the Civica Data tab.
 * Values are returned in each source's NATIVE scale (with bounds +
 * orientation) so the chart owns display normalisation. Soft-fails to an
 * empty result when the country has no history rows.
 */
export interface IndicatorHistorySeries {
  dimension: string;
  indicator: string;
  sourceId: string;
  nativeMin: number;
  nativeMax: number;
  isInverted: boolean;
  points: Array<{ year: number; value: number }>;
  availability: Array<{
    year: number;
    status: import("@/lib/data/value-state").DataValueStatus;
    reason: string | null;
  }>;
  lineage: Array<{
    upstreamRelease: string;
    artifactHash: string;
    artifactKind: string;
    temporalCoverage: string;
    licenseUrl: string;
    transformationId: string;
    substitutionReason: string | null;
    methodVersion: string;
  }>;
}

type IndicatorHistoryValueRow = {
  dimension: string;
  indicator: string;
  sourceId: string;
  nativeMin: number;
  nativeMax: number;
  isInverted: boolean;
  year: number;
  value: number | null;
  valueStatus: string | null;
  valueStatusReason: string | null;
  upstreamRelease: string;
  artifactHash: string;
  artifactKind: string;
  temporalCoverage: string;
  licenseUrl: string;
  transformationId: string;
  substitutionReason: string | null;
  methodVersion: string;
};

/** `iso3`: the country the rows belong to, whose borrowed years are left out (`borrowed-years.ts`). */
export function buildIndicatorHistorySeries(
  rows: IndicatorHistoryValueRow[],
  iso3: string | null,
): IndicatorHistorySeries[] {
  const byIndicator = new Map<string, IndicatorHistorySeries>();
  for (const r of rows) {
    if (isBorrowed({ ...r, iso3 })) continue;
    const seriesKey = `${r.sourceId}:${r.indicator}`;
    let series = byIndicator.get(seriesKey);
    if (!series) {
      series = {
        dimension: r.dimension,
        indicator: r.indicator,
        sourceId: r.sourceId,
        nativeMin: r.nativeMin,
        nativeMax: r.nativeMax,
        isInverted: r.isInverted,
        points: [],
        availability: [],
        lineage: [],
      };
      byIndicator.set(seriesKey, series);
    }
    const lineage = {
      upstreamRelease: r.upstreamRelease,
      artifactHash: r.artifactHash,
      artifactKind: r.artifactKind,
      temporalCoverage: r.temporalCoverage,
      licenseUrl: r.licenseUrl,
      transformationId: r.transformationId,
      substitutionReason: r.substitutionReason,
      methodVersion: r.methodVersion,
    };
    if (
      !series.lineage.some(
        (entry) =>
          entry.artifactHash === lineage.artifactHash &&
          entry.upstreamRelease === lineage.upstreamRelease &&
          entry.transformationId === lineage.transformationId &&
          entry.methodVersion === lineage.methodVersion,
      )
    ) {
      series.lineage.push(lineage);
    }
    const status = parseDataValueStatus(r.valueStatus);
    if ((status === "observed" || status === "disputed") && r.value != null) {
      series.points.push({ year: r.year, value: r.value });
    }
    if (status !== "observed") {
      series.availability.push({
        year: r.year,
        status,
        reason: r.valueStatusReason?.trim() || null,
      });
    }
  }
  return Array.from(byIndicator.values())
    .map((series) => ({
      ...series,
      points: [...series.points].sort((a, b) => a.year - b.year),
      availability: [...series.availability].sort(
        (a, b) => a.year - b.year || a.status.localeCompare(b.status),
      ),
      lineage: [...series.lineage].sort(
        (a, b) =>
          a.upstreamRelease.localeCompare(b.upstreamRelease) ||
          a.artifactHash.localeCompare(b.artifactHash),
      ),
    }))
    .sort(
      (a, b) =>
        a.sourceId.localeCompare(b.sourceId) ||
        a.indicator.localeCompare(b.indicator),
    );
}

export async function getIndicatorHistoryForCountry(
  slug: string,
): Promise<IndicatorHistorySeries[]> {
  const jurisdiction = await getJurisdictionRow(slug);
  if (!jurisdiction) return [];

  const rows = await db
    .select({
      dimension: indicatorHistory.dimension,
      indicator: indicatorHistory.indicator,
      sourceId: indicatorHistory.sourceId,
      nativeMin: indicatorHistory.nativeMin,
      nativeMax: indicatorHistory.nativeMax,
      isInverted: indicatorHistory.isInverted,
      year: indicatorHistory.year,
      value: indicatorHistory.value,
      valueStatus: indicatorHistory.valueStatus,
      valueStatusReason: indicatorHistory.valueStatusReason,
      upstreamRelease: indicatorHistory.upstreamRelease,
      artifactHash: indicatorHistory.artifactHash,
      artifactKind: indicatorHistory.artifactKind,
      temporalCoverage: indicatorHistory.temporalCoverage,
      licenseUrl: indicatorHistory.licenseUrl,
      transformationId: indicatorHistory.transformationId,
      substitutionReason: indicatorHistory.substitutionReason,
      methodVersion: indicatorHistory.methodVersion,
    })
    .from(indicatorHistory)
    .where(eq(indicatorHistory.jurisdictionId, jurisdiction.id))
    .orderBy(asc(indicatorHistory.indicator), asc(indicatorHistory.year));

  return buildIndicatorHistorySeries(rows, jurisdiction.iso3);
}
