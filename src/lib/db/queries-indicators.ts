import { and, eq, asc, sql } from "drizzle-orm";
import { z } from "zod";
import { GOVERNANCE_EVIDENCE_YEAR } from "@/lib/ci/governance-evidence";
import { parseDataValueStatus } from "@/lib/data/value-state";
import { isBorrowed } from "@/lib/indicators/borrowed-years";
import { db } from "./index";
import { getJurisdictionRow } from "./queries-jurisdictions";
import { readerNameOf } from "./reader-name";
import { parseRows } from "./rows";
import { indicatorHistory } from "./schema";
import { sharedRead } from "./shared-read";

/**
 * Long-run indicator history for a country — every year of every source
 * indicator in `indicator_history` for the given slug, grouped by dimension.
 *
 * Backs the measures on a country's first page and the list of series on its
 * data page.
 * Values are returned in each source's NATIVE scale (with bounds +
 * orientation). Empty when the country has no history rows.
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

export async function getIndicatorHistoryForJurisdiction(
  jurisdictionId: string,
  iso3: string | null,
  filters?: { indicator?: string | null; sourceId?: string | null },
): Promise<IndicatorHistorySeries[]> {
  const conditions = [eq(indicatorHistory.jurisdictionId, jurisdictionId)];
  if (filters?.indicator) {
    conditions.push(eq(indicatorHistory.indicator, filters.indicator));
  }
  if (filters?.sourceId) {
    conditions.push(eq(indicatorHistory.sourceId, filters.sourceId));
  }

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
    .where(conditions.length === 1 ? conditions[0] : and(...conditions))
    .orderBy(asc(indicatorHistory.indicator), asc(indicatorHistory.year));

  return buildIndicatorHistorySeries(rows, iso3);
}

export async function getIndicatorHistoryForCountry(
  slug: string,
): Promise<IndicatorHistorySeries[]> {
  const jurisdiction = await getJurisdictionRow(slug);
  if (!jurisdiction) return [];
  return getIndicatorHistoryForJurisdiction(jurisdiction.id, jurisdiction.iso3);
}

const worldRow = z.object({ measure: z.string(), key: z.string(), name: z.string(), year: z.number(), value: z.number() });

/** One sovereign state's figure of one year. `key` is its slug, `measure` is "undp_hdi:hdi". */
export type IndicatorWorldFigure = z.infer<typeof worldRow>;

/**
 * Which rows of `indicator_history history` every country's data page draws:
 * Freedom House's score for the year of the evidence release, and the Human
 * Development Index for the newest year that is as good as complete, because a
 * new edition can arrive a few countries at a time. The shared fingerprint in
 * `src/lib/platform/page-fingerprints.ts` covers the same rows, so a change in
 * any state rebuilds the pages it is drawn on.
 */
export const INDICATOR_WORLD_ROWS = sql`history.value IS NOT NULL
  AND (
    (history.source_id = 'freedom_house' AND history.indicator = 'fh_total_score' AND history.year = ${GOVERNANCE_EVIDENCE_YEAR})
    OR (history.source_id = 'undp_hdi' AND history.indicator = 'hdi' AND history.year = (
      SELECT year FROM (
        SELECT year, count(*) AS held, max(count(*)) OVER () AS most
        FROM indicator_history
        WHERE source_id = 'undp_hdi' AND indicator = 'hdi' AND value IS NOT NULL
        GROUP BY year
      ) years WHERE held >= 0.9 * most ORDER BY year DESC LIMIT 1
    ))
  )`;

/** Every sovereign state on the two measures the evidence release does not hold. */
export const getIndicatorWorld = sharedRead(async (): Promise<IndicatorWorldFigure[]> => {
  const result = await db.execute(sql`
    SELECT history.source_id || ':' || history.indicator AS "measure",
      jurisdiction.slug AS "key",
      ${readerNameOf("jurisdiction")} AS "name",
      history.year AS "year",
      history.value AS "value"
    FROM indicator_history history
    INNER JOIN jurisdictions jurisdiction ON jurisdiction.id = history.jurisdiction_id
    WHERE jurisdiction.type = 'sovereign_state'
      AND ${INDICATOR_WORLD_ROWS}
  `);
  return parseRows(result, worldRow);
});
