import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { readerNameColumn } from "@/lib/db/reader-name";
import {
  indicatorHistory,
  jurisdictions,
  sources,
} from "@/lib/db/schema";
import { readerReleaseLabel } from "@/lib/indicators/release-label";
import type { GovernanceChangeArchive } from "./explorer";

/**
 * Every retained observation of one publisher series, plus its release
 * metadata. The metadata repeats on each stored row, so it is aggregated in
 * its own small read instead of travelling with every country-year.
 */
export async function getGovernanceChangeArchive(
  sourceId: string,
  indicator: string,
): Promise<GovernanceChangeArchive> {
  const observed = and(
    eq(indicatorHistory.sourceId, sourceId),
    eq(indicatorHistory.indicator, indicator),
    eq(jurisdictions.type, "sovereign_state"),
    inArray(indicatorHistory.valueStatus, ["observed", "disputed"]),
    isNotNull(indicatorHistory.value),
  );
  const [[metadata], rows] = await Promise.all([
    db
      .select({
        isInverted: sql<boolean | null>`bool_or(${indicatorHistory.isInverted})`,
        upstreamReleases: sql<
          string[] | null
        >`array_agg(DISTINCT ${indicatorHistory.upstreamRelease})`,
        methodVersions: sql<
          string[] | null
        >`array_agg(DISTINCT ${indicatorHistory.methodVersion})`,
        artifactHashes: sql<
          string[] | null
        >`array_agg(DISTINCT ${indicatorHistory.artifactHash})`,
        sourceLastSyncAt: sql<Date | null>`max(${sources.lastSyncAt})`.mapWith(
          sources.lastSyncAt,
        ),
      })
      .from(indicatorHistory)
      .innerJoin(
        jurisdictions,
        eq(indicatorHistory.jurisdictionId, jurisdictions.id),
      )
      .innerJoin(sources, eq(indicatorHistory.sourceId, sources.id))
      .where(observed),
    db
      .select({
        name: readerNameColumn,
        slug: jurisdictions.slug,
        years: sql<
          number[]
        >`array_agg(${indicatorHistory.year} ORDER BY ${indicatorHistory.year})`,
        values: sql<
          number[]
        >`array_agg(${indicatorHistory.value} ORDER BY ${indicatorHistory.year})`,
      })
      .from(indicatorHistory)
      .innerJoin(
        jurisdictions,
        eq(indicatorHistory.jurisdictionId, jurisdictions.id),
      )
      .where(observed)
      .groupBy(jurisdictions.id, readerNameColumn, jurisdictions.slug)
      .orderBy(asc(readerNameColumn)),
  ]);
  return {
    countries: rows.map(({ name, slug, years, values }) => {
      const run = new Array<number | null>(years.at(-1)! - years[0] + 1).fill(
        null,
      );
      years.forEach((year, index) => {
        run[year - years[0]] = values[index];
      });
      return { name, slug, firstYear: years[0], values: run };
    }),
    isInverted: metadata?.isInverted ?? false,
    sourceLastSyncAt: metadata?.sourceLastSyncAt?.toISOString() ?? null,
    // As readers are told them: the archive travels to the browser.
    upstreamReleases: [...new Set((metadata?.upstreamReleases ?? []).map(readerReleaseLabel))],
    methodVersions: metadata?.methodVersions ?? [],
    artifactHashes: metadata?.artifactHashes ?? [],
  };
}
