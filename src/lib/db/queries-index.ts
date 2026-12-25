import { eq, and, asc, sql } from "drizzle-orm";
import { CURRENT_CI_METHODOLOGY_VERSION, CURRENT_CI_RELEASE_ID } from "@/lib/ci/current-release";
import { displayDimensionScore } from "@/lib/ci/normalize-v2";
import { assertCiReleaseCompositeRow, selectCiReleaseDimensionRows } from "@/lib/ci/release-selection";
import { loadPublishedCiRelease } from "@/lib/ci/release-store";
import { DEFAULT_GOVERNMENT_TAXONOMY_VERSION } from "@/lib/government-taxonomy";
import { buildGovernmentClassificationMap } from "./government-taxonomy";
import { db } from "./index";
import type { RankingMetricCell } from "./queries-rankings";
import { toIso } from "./rows";
import { jurisdictions, ciCompositeScores, ciDimensionScores, ciMethodologyVersions } from "./schema";
import { resultRows } from "./rows";

/**
 * Build one Beta CI-dimension ranking cell from a raw `ci_dimension_scores`
 * row's `raw_value` + `source_id`, using the same v2 fixed-bound transform
 * as the headline composite (`displayDimensionScore`). Returns null when the
 * raw value is missing or the source isn't in the v2 bounds table — the
 * caller must hide the cell rather than fall back to the legacy
 * `normalized_score` column, which does not reconcile with the Beta
 * headline. Pure and DB-free so it is directly regression-testable.
 */
export function rankingDimensionCell(
  rawValue: number | string | null | undefined,
  sourceId: string,
  createdAt: string | Date | null,
): RankingMetricCell | null {
  const numeric =
    rawValue === null || rawValue === undefined ? null : Number(rawValue);
  const value = displayDimensionScore(numeric, sourceId);
  if (value === null) return null;
  return { value, source: sourceId, retrievedAt: toIso(createdAt) };
}

export async function getCIRankings(
  quarter?: string,
  filters?: {
    continent?: string;
    governmentType?: string;
    /** @deprecated Phase 3 of structural_family removal — pass
     *  `vdemRow` / `worldBankRegion` / `worldBankIncomeGroup` /
     *  `cgvRegime` instead. Retained for the API deprecation window
     *  but no longer wired to any UI surface as of 2026-05-02. */
    structuralFamily?: string;
    /** Phase 3 — peer-grouping filters. Multiple filters AND together. */
    vdemRow?: string;
    worldBankRegion?: string;
    worldBankIncomeGroup?: string;
    cgvRegime?: string;
    /** Defaults to the current public research-beta methodology. */
    methodologyVersion?: string;
    /** Exact closed release. Methodology-only selection is not sufficient. */
    releaseId?: string;
  },
) {
  const release = await loadPublishedCiRelease(
    filters?.releaseId ?? CURRENT_CI_RELEASE_ID,
  );
  if (
    filters?.methodologyVersion &&
    filters.methodologyVersion !== release.methodologyVersion
  ) {
    throw new Error(
      `${release.releaseId} does not use methodology ${filters.methodologyVersion}`,
    );
  }
  if (quarter && quarter !== release.quarter)
    throw new Error(`${release.releaseId} does not contain quarter ${quarter}`);
  const methodologyVersion = release.methodologyVersion;
  const q = release.quarter;
  const continentFilter = filters?.continent
    ? sql`AND j.continent = ${filters.continent}`
    : sql``;
  const govTypeFilter = filters?.governmentType
    ? sql`AND j.government_type = ${filters.governmentType}`
    : sql``;
  const familyFilter = filters?.structuralFamily
    ? sql`AND EXISTS (
        SELECT 1 FROM government_taxonomies gt
        WHERE gt.jurisdiction_id = j.id
          AND gt.taxonomy_version = '2026_v1'
          AND gt.structural_family = ${filters.structuralFamily}
      )`
    : sql``;
  const peerLensFilter = (factKey: string, value: string | undefined) =>
    value
      ? sql`AND EXISTS (
          SELECT 1 FROM country_facts cf
          WHERE cf.jurisdiction_id = j.id
            AND cf.fact_key = ${factKey}
            AND cf.status = 'active'
            AND cf.fact_value = ${value}
        )`
      : sql``;
  const vdemFilter = peerLensFilter("vdem_row", filters?.vdemRow);
  const wbRegionFilter = peerLensFilter(
    "world_bank_region",
    filters?.worldBankRegion,
  );
  const wbIncomeFilter = peerLensFilter(
    "world_bank_income_group",
    filters?.worldBankIncomeGroup,
  );
  const cgvFilter = filters?.cgvRegime
    ? sql`AND EXISTS (
        SELECT 1 FROM government_taxonomies gt
        WHERE gt.jurisdiction_id = j.id
          AND gt.taxonomy_version = ${DEFAULT_GOVERNMENT_TAXONOMY_VERSION}
          AND gt.regime_type_cgv = ${filters.cgvRegime}
      )`
    : sql``;

  const result = await db.execute(sql`
    SELECT
      cs.score,
      cs.score_lower          AS "scoreLower",
      cs.score_upper          AS "scoreUpper",
      cs.completeness_flag    AS "completenessFlag",
      cs.vintage_label        AS "vintageLabel",
      cs.supersedes_vintage_label AS "supersedesVintageLabel",
      cs.rank,
      (SELECT COUNT(*)::int
       FROM ci_composite_scores tied
       WHERE tied.release_id = cs.release_id
         AND tied.score = cs.score) AS "tieCount",
      cs.total_ranked         AS "totalRanked",
      cs.is_partial           AS "isPartial",
      cs.dimensions_available AS "dimensionsAvailable",
      cs.missing_dimensions   AS "missingDimensions",
      cs.methodology_version  AS "methodologyVersion",
      cs.release_id           AS "releaseId",
      cs.content_hash         AS "contentHash",
      cs.derivation_version_key AS "derivationVersionKey",
      cs.derivation_versions  AS "derivationVersions",
      j.id                    AS "jurisdictionId",
      j.slug,
      j.name,
      j.iso2,
      j.iso3,
      j.continent,
      j.government_type       AS "governmentType",
      j.government_type_detail AS "governmentTypeDetail",
      j.population,
      j.flag_url              AS "flagUrl"
    FROM ci_composite_scores cs
    JOIN jurisdictions j ON cs.jurisdiction_id = j.id
    WHERE cs.quarter = ${q}
      AND cs.methodology_version = ${methodologyVersion}
      AND cs.release_id = ${release.releaseId}
      AND j.type = 'sovereign_state'
      ${continentFilter}
      ${govTypeFilter}
      ${familyFilter}
      ${vdemFilter}
      ${wbRegionFilter}
      ${wbIncomeFilter}
      ${cgvFilter}
    ORDER BY cs.rank ASC, j.id ASC
  `);
  const rows = resultRows(result);
  const typedRows = rows as Array<
    {
      jurisdictionId: string;
      slug: string;
      iso3?: string | null;
      governmentType?: string | null;
      governmentTypeDetail?: string | null;
    } & Record<string, unknown>
  >;
  for (const row of typedRows) {
    assertCiReleaseCompositeRow(row as never, release.releaseId);
  }
  const classificationMap = await buildGovernmentClassificationMap(
    typedRows.map((row) => ({
      id: row.jurisdictionId,
      slug: row.slug,
      iso3: (row.iso3 as string | null | undefined) ?? null,
      governmentType: (row.governmentType as string | null | undefined) ?? null,
      governmentTypeDetail:
        (row.governmentTypeDetail as string | null | undefined) ?? null,
    })),
  );
  return typedRows.map((row) => ({
    ...row,
    governmentClassification: classificationMap.get(row.jurisdictionId) ?? null,
  }));
}

export async function getCICountryDetail(
  slug: string,
  quarter?: string,
  releaseId: string = CURRENT_CI_RELEASE_ID,
) {
  const release = await loadPublishedCiRelease(releaseId);
  if (quarter && quarter !== release.quarter)
    throw new Error(`${release.releaseId} does not contain quarter ${quarter}`);
  const q = release.quarter;
  const methodologyVersion = release.methodologyVersion;

  const jurisdiction = await db
    .select()
    .from(jurisdictions)
    .where(eq(jurisdictions.slug, slug))
    .limit(1);

  if (!jurisdiction[0]) return null;

  const jId = jurisdiction[0].id;

  const [composite] = await db
    .select({
      jurisdictionId: ciCompositeScores.jurisdictionId,
      quarter: ciCompositeScores.quarter,
      score: ciCompositeScores.score,
      scoreLower: ciCompositeScores.scoreLower,
      scoreUpper: ciCompositeScores.scoreUpper,
      completenessFlag: ciCompositeScores.completenessFlag,
      vintageLabel: ciCompositeScores.vintageLabel,
      supersedesVintageLabel: ciCompositeScores.supersedesVintageLabel,
      rank: ciCompositeScores.rank,
      tieCount: sql<number>`(
        SELECT COUNT(*)::int FROM ci_composite_scores tied
        WHERE tied.release_id = ${ciCompositeScores.releaseId}
          AND tied.score = ${ciCompositeScores.score}
      )`,
      totalRanked: ciCompositeScores.totalRanked,
      isPartial: ciCompositeScores.isPartial,
      dimensionsAvailable: ciCompositeScores.dimensionsAvailable,
      missingDimensions: ciCompositeScores.missingDimensions,
      methodologyVersion: ciCompositeScores.methodologyVersion,
      releaseId: ciCompositeScores.releaseId,
      contentHash: ciCompositeScores.contentHash,
      derivationVersionKey: ciCompositeScores.derivationVersionKey,
      derivationVersions: ciCompositeScores.derivationVersions,
      calculatedAt: ciCompositeScores.calculatedAt,
    })
    .from(ciCompositeScores)
    .where(
      sql`${ciCompositeScores.jurisdictionId} = ${jId}
        AND ${ciCompositeScores.quarter} = ${q}
        AND ${ciCompositeScores.methodologyVersion} = ${methodologyVersion}
        AND ${ciCompositeScores.releaseId} = ${release.releaseId}`,
    )
    .limit(1);

  const dimensions = await db
    .select({
      jurisdictionId: ciDimensionScores.jurisdictionId,
      dimension: ciDimensionScores.dimension,
      normalizedScore: ciDimensionScores.normalizedScore,
      rawValue: ciDimensionScores.rawValue,
      sourceId: ciDimensionScores.sourceId,
      indicatorId: ciDimensionScores.indicatorId,
      quarter: ciDimensionScores.quarter,
      methodologyVersion: ciDimensionScores.methodologyVersion,
      transformationId: ciDimensionScores.transformationId,
      methodVersion: ciDimensionScores.methodVersion,
      artifactHash: ciDimensionScores.artifactHash,
      upstreamRelease: ciDimensionScores.upstreamRelease,
      artifactKind: ciDimensionScores.artifactKind,
      temporalCoverage: ciDimensionScores.temporalCoverage,
      licenseUrl: ciDimensionScores.licenseUrl,
      substitutionReason: ciDimensionScores.substitutionReason,
      releaseId: ciDimensionScores.releaseId,
      derivationVersionKey: ciDimensionScores.derivationVersionKey,
      derivationVersions: ciDimensionScores.derivationVersions,
    })
    .from(ciDimensionScores)
    .where(
      // Pin the methodology version — without it, quarters carrying both
      // v1.0 and beta rows (e.g. 2023-Q4) mix legacy raw values into a
      // beta-labeled breakdown. Matches the pin on the composite above and
      // on compareCICountries / getCIByGovernmentTypeDots.
      sql`${ciDimensionScores.jurisdictionId} = ${jId} AND ${ciDimensionScores.quarter} = ${q} AND ${ciDimensionScores.methodologyVersion} = ${methodologyVersion} AND ${ciDimensionScores.releaseId} = ${release.releaseId}`,
    );

  const releaseDimensions = selectCiReleaseDimensionRows(
    dimensions,
    release.releaseId,
  );
  if (composite) {
    assertCiReleaseCompositeRow(composite, release.releaseId);
  }
  const classificationMap = await buildGovernmentClassificationMap([
    jurisdiction[0],
  ]);

  return {
    jurisdiction: {
      ...jurisdiction[0],
      governmentClassification:
        classificationMap.get(jurisdiction[0].id) ?? null,
    },
    composite: composite ?? null,
    dimensions: releaseDimensions,
  };
}

export async function getCICountryHistory(
  slug: string,
  releaseId: string = CURRENT_CI_RELEASE_ID,
) {
  const release = await loadPublishedCiRelease(releaseId);
  const jurisdiction = await db
    .select({ id: jurisdictions.id })
    .from(jurisdictions)
    .where(eq(jurisdictions.slug, slug))
    .limit(1);

  if (!jurisdiction[0]) return [];

  // Filter to a single methodology version — without this the chart mixes
  // retired v1.0 and live beta rows for the same quarter, producing a
  // duplicate-quarter zig-zag timeline.
  const rows = await db
    .select({
      quarter: ciCompositeScores.quarter,
      score: ciCompositeScores.score,
      scoreLower: ciCompositeScores.scoreLower,
      scoreUpper: ciCompositeScores.scoreUpper,
      completenessFlag: ciCompositeScores.completenessFlag,
      vintageLabel: ciCompositeScores.vintageLabel,
      supersedesVintageLabel: ciCompositeScores.supersedesVintageLabel,
      rank: ciCompositeScores.rank,
      totalRanked: ciCompositeScores.totalRanked,
      isPartial: ciCompositeScores.isPartial,
      dimensionsAvailable: ciCompositeScores.dimensionsAvailable,
      missingDimensions: ciCompositeScores.missingDimensions,
      methodologyVersion: ciCompositeScores.methodologyVersion,
      releaseId: ciCompositeScores.releaseId,
      contentHash: ciCompositeScores.contentHash,
      derivationVersionKey: ciCompositeScores.derivationVersionKey,
      derivationVersions: ciCompositeScores.derivationVersions,
      jurisdictionId: ciCompositeScores.jurisdictionId,
    })
    .from(ciCompositeScores)
    .where(
      and(
        eq(ciCompositeScores.jurisdictionId, jurisdiction[0].id),
        eq(ciCompositeScores.methodologyVersion, release.methodologyVersion),
        eq(ciCompositeScores.quarter, release.quarter),
        eq(ciCompositeScores.releaseId, release.releaseId),
      ),
    )
    .orderBy(asc(ciCompositeScores.quarter));
  for (const row of rows) {
    assertCiReleaseCompositeRow(row, release.releaseId);
  }
  return rows.map(({ quarter, score, rank, totalRanked, isPartial }) => ({
    quarter,
    score,
    rank,
    totalRanked,
    isPartial,
  }));
}

export async function compareCICountries(
  slugs: string[],
  quarter?: string,
  releaseId: string = CURRENT_CI_RELEASE_ID,
) {
  if (slugs.length === 0) return [];
  const release = await loadPublishedCiRelease(releaseId);
  if (quarter && quarter !== release.quarter)
    throw new Error(`${release.releaseId} does not contain quarter ${quarter}`);
  const q = release.quarter;

  const countries = await db
    .select()
    .from(jurisdictions)
    .where(sql`${jurisdictions.slug} IN ${slugs}`);

  const jIds = countries.map((c) => c.id);
  if (jIds.length === 0) return [];

  // Pin the methodology version (beta) so /compare and /api/v1/index/compare
  // never surface a legacy v1.0 score that disagrees with the country page,
  // leaderboard, and detail API (all beta-only).
  const composites = await db
    .select({
      jurisdictionId: ciCompositeScores.jurisdictionId,
      quarter: ciCompositeScores.quarter,
      score: ciCompositeScores.score,
      scoreLower: ciCompositeScores.scoreLower,
      scoreUpper: ciCompositeScores.scoreUpper,
      completenessFlag: ciCompositeScores.completenessFlag,
      vintageLabel: ciCompositeScores.vintageLabel,
      supersedesVintageLabel: ciCompositeScores.supersedesVintageLabel,
      rank: ciCompositeScores.rank,
      totalRanked: ciCompositeScores.totalRanked,
      isPartial: ciCompositeScores.isPartial,
      dimensionsAvailable: ciCompositeScores.dimensionsAvailable,
      missingDimensions: ciCompositeScores.missingDimensions,
      methodologyVersion: ciCompositeScores.methodologyVersion,
      releaseId: ciCompositeScores.releaseId,
      contentHash: ciCompositeScores.contentHash,
      derivationVersionKey: ciCompositeScores.derivationVersionKey,
      derivationVersions: ciCompositeScores.derivationVersions,
      calculatedAt: ciCompositeScores.calculatedAt,
    })
    .from(ciCompositeScores)
    .where(
      sql`${ciCompositeScores.jurisdictionId} IN ${jIds} AND ${ciCompositeScores.quarter} = ${q} AND ${ciCompositeScores.methodologyVersion} = ${release.methodologyVersion} AND ${ciCompositeScores.releaseId} = ${release.releaseId}`,
    );

  const dimensions = await db
    .select()
    .from(ciDimensionScores)
    .where(
      sql`${ciDimensionScores.jurisdictionId} IN ${jIds} AND ${ciDimensionScores.quarter} = ${q} AND ${ciDimensionScores.methodologyVersion} = ${release.methodologyVersion} AND ${ciDimensionScores.releaseId} = ${release.releaseId}`,
    );
  const releaseDimensions = selectCiReleaseDimensionRows(
    dimensions,
    release.releaseId,
  );
  for (const composite of composites) {
    assertCiReleaseCompositeRow(composite, release.releaseId);
  }

  const classificationMap = await buildGovernmentClassificationMap(countries);

  return countries.map((country) => ({
    jurisdiction: {
      ...country,
      governmentClassification: classificationMap.get(country.id) ?? null,
    },
    composite: composites.find((c) => c.jurisdictionId === country.id) ?? null,
    dimensions: releaseDimensions.filter(
      (d) => d.jurisdictionId === country.id,
    ),
  }));
}

export async function getCIByGovernmentTypeDots(
  quarter?: string,
  releaseId: string = CURRENT_CI_RELEASE_ID,
) {
  const release = await loadPublishedCiRelease(releaseId);
  if (quarter && quarter !== release.quarter)
    throw new Error(`${release.releaseId} does not contain quarter ${quarter}`);
  const q = release.quarter;
  const result = await db.execute(sql`
    SELECT
      j.id               AS "jurisdictionId",
      j.government_type  AS "governmentType",
      j.government_type_detail AS "governmentTypeDetail",
      j.slug,
      j.name,
      j.iso2,
      j.iso3,
      cs.score,
      cs.score_lower AS "scoreLower",
      cs.score_upper AS "scoreUpper",
      cs.completeness_flag AS "completenessFlag",
      cs.vintage_label AS "vintageLabel",
      cs.supersedes_vintage_label AS "supersedesVintageLabel",
      cs.rank,
      cs.total_ranked AS "totalRanked",
      cs.is_partial AS "isPartial",
      cs.dimensions_available AS "dimensionsAvailable",
      cs.missing_dimensions AS "missingDimensions",
      cs.methodology_version AS "methodologyVersion",
      cs.release_id AS "releaseId",
      cs.content_hash AS "contentHash",
      cs.derivation_version_key AS "derivationVersionKey",
      cs.derivation_versions AS "derivationVersions"
    FROM ci_composite_scores cs
    JOIN jurisdictions j ON cs.jurisdiction_id = j.id
    WHERE cs.quarter = ${q}
      AND cs.methodology_version = ${release.methodologyVersion}
      AND cs.release_id = ${release.releaseId}
      AND j.government_type IS NOT NULL
      AND j.type = 'sovereign_state'
    ORDER BY j.government_type, cs.score DESC
  `);
  const rows = resultRows(result);
  const typedRows = rows as Array<{
    jurisdictionId: string;
    governmentType: string;
    governmentTypeDetail?: string | null;
    slug: string;
    name: string;
    iso2?: string | null;
    iso3?: string | null;
    score: number;
  } & Record<string, unknown>>;
  for (const row of typedRows) {
    assertCiReleaseCompositeRow(row as never, release.releaseId);
  }
  const classificationMap = await buildGovernmentClassificationMap(
    typedRows.map((row) => ({
      id: row.jurisdictionId,
      slug: row.slug,
      iso3: row.iso3 ?? null,
      governmentType: row.governmentType ?? null,
      governmentTypeDetail: row.governmentTypeDetail ?? null,
    })),
  );
  return typedRows.map((row) => ({
    ...row,
    governmentClassification: classificationMap.get(row.jurisdictionId) ?? null,
  }));
}

export async function getCIMethodology(versionId?: string) {
  const [row] = await db
    .select()
    .from(ciMethodologyVersions)
    .where(
      eq(
        ciMethodologyVersions.id,
        versionId ?? CURRENT_CI_METHODOLOGY_VERSION,
      ),
    )
    .limit(1);
  return row ?? null;
}
