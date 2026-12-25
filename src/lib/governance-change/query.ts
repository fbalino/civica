import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { readerNameColumn } from "@/lib/db/reader-name";
import {
  indicatorHistory,
  jurisdictions,
  sources,
} from "@/lib/db/schema";
import { isBorrowed } from "@/lib/indicators/borrowed-years";
import { readerReleaseLabel } from "@/lib/indicators/release-label";
import type { GovernanceChangeArchive } from "./explorer";

/**
 * One country's run from its first own year to its last, with a hole where it
 * has no value. Years that hold another state's values are such holes. None
 * where nothing of its own is left.
 */
export function archivedRun(
  { name, slug, iso3, years, values }: { name: string; slug: string; iso3: string | null; years: readonly number[]; values: readonly number[] },
  series: { sourceId: string; indicator: string },
): GovernanceChangeArchive["countries"][number][] {
  const own = years.flatMap((year, index) => (isBorrowed({ ...series, iso3, year }) ? [] : [{ year, value: values[index] }]));
  if (own.length === 0) return [];
  const firstYear = own[0].year;
  const run = new Array<number | null>(own.at(-1)!.year - firstYear + 1).fill(null);
  for (const { year, value } of own) run[year - firstYear] = value;
  return [{ name, slug, firstYear, values: run }];
}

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
        iso3: jurisdictions.iso3,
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
      .groupBy(jurisdictions.id, readerNameColumn, jurisdictions.slug, jurisdictions.iso3)
      .orderBy(asc(readerNameColumn)),
  ]);
  return {
    countries: rows.flatMap((row) => archivedRun(row, { sourceId, indicator })),
    isInverted: metadata?.isInverted ?? false,
    sourceLastSyncAt: metadata?.sourceLastSyncAt?.toISOString() ?? null,
    // As readers are told them: the archive travels to the browser.
    upstreamReleases: [...new Set((metadata?.upstreamReleases ?? []).map(readerReleaseLabel))],
    methodVersions: metadata?.methodVersions ?? [],
    artifactHashes: metadata?.artifactHashes ?? [],
  };
}
