import {
  apiResponse,
  apiError,
  corsOptions,
  withRateLimit,
  CI_METHODOLOGY_META,
  CORS_HEADERS,
} from "@/lib/api/helpers";
import { db } from "@/lib/db";
import { getJurisdictionBySlug } from "@/lib/db/queries-jurisdictions";
import { ciCompositeScores, ciDimensionScores } from "@/lib/db/schema";
import {
  assertCiReleaseCompositeRow,
  displayCiReleaseDimensionScore,
  isCiReleaseConsistencyError,
  publicCiReleaseIdentity,
  selectCiReleaseDimensionRows,
} from "@/lib/ci/release-selection";
import { loadPublishedCiRelease } from "@/lib/ci/release-store";
import {
  INDEX_COMPOSITE_DEPRECATION_HEADERS,
  STRUCTURAL_FAMILY_DEPRECATION_META,
  STRUCTURAL_FAMILY_DEPRECATION_HEADERS,
  retiredIndexApiResponse,
  withIndexDispositionDeprecation,
  withStructuralFamilyDeprecation,
} from "@/lib/api/deprecation";
import { and, eq, sql } from "drizzle-orm";
import { shapeIndexCountryData } from "@/lib/api/contract/shapes";
import { parsePublishedCiCompleteness } from "@/lib/ci/missingness-policy";
import {
  parsePathContract,
  parseQueryContract,
} from "@/lib/api/request-contract";
import { publicCiPublicationComponents } from "@/lib/ci/publication-components";

/**
 * This endpoint serves the current closed release by default. Pass an exact
 * registered `?release=...` to reproduce an archived calculation. Current fields include the
 * uncertainty posture, completeness flag, and vintage label alongside the
 * integer score; categorical country grades are not part of the public shape.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ country_slug: string }> },
) {
  const rateLimited = await withRateLimit(request);
  if (rateLimited) return withIndexDispositionDeprecation(rateLimited);
  const errorHeaders = {
    ...CORS_HEADERS,
    ...INDEX_COMPOSITE_DEPRECATION_HEADERS,
    ...STRUCTURAL_FAMILY_DEPRECATION_HEADERS,
  };
  const path = await parsePathContract(params, "jurisdiction-slug-params/v1", {
    errorHeaders,
  });
  if (!path.ok) return path.response;
  const query = parseQueryContract(request, "v1-index-country-query/v1", {
    errorHeaders,
  });
  if (!query.ok) return query.response;
  const retired = retiredIndexApiResponse();
  if (retired) return retired;

  try {
    const slug = path.data.slug;
    const release = await loadPublishedCiRelease(query.data.release);
    const methodologyVersion = release.methodologyVersion;

    const jurisdiction = await getJurisdictionBySlug(slug);
    if (!jurisdiction) {
      return withIndexDispositionDeprecation(
        withStructuralFamilyDeprecation(apiError("Country not found", 404)),
      );
    }

    // The release contract chooses one exact methodology/quarter coordinate.
    // Missing data stays missing; this endpoint never falls through to another release.
    const releaseScore = await db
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
      })
      .from(ciCompositeScores)
      .where(
        and(
          eq(ciCompositeScores.jurisdictionId, jurisdiction.id),
          eq(ciCompositeScores.methodologyVersion, methodologyVersion),
          eq(ciCompositeScores.quarter, release.quarter),
          eq(ciCompositeScores.releaseId, release.releaseId),
        ),
      )
      .limit(1);

    const composite = releaseScore[0];
    if (!composite) {
      return withIndexDispositionDeprecation(
        withStructuralFamilyDeprecation(
          apiError(
            "No Index score is available for this country and release.",
            404,
          ),
        ),
      );
    }

    const dimensionRows = await db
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
        sql`${ciDimensionScores.jurisdictionId} = ${jurisdiction.id}
          AND ${ciDimensionScores.quarter} = ${release.quarter}
          AND ${ciDimensionScores.methodologyVersion} = ${release.methodologyVersion}
          AND ${ciDimensionScores.releaseId} = ${release.releaseId}`,
      );

    // Emit the per-dimension DISPLAY score on the SAME v2 fixed-bound
    // scale as the headline composite (see normalize-v2.ts), so this
    // endpoint reconciles with the country page, /compare, the embed
    // card, and /api/v1/countries. The stored `normalized_score` column
    // is the legacy v1 observed-min-max value and does NOT sum to the v2
    // headline; fall back to it only when raw value / source is missing.
    const dimensions = selectCiReleaseDimensionRows(
      dimensionRows,
      release.releaseId,
    ).map((d) => ({
      dimension: d.dimension,
      normalizedScore:
        displayCiReleaseDimensionScore(d, release.releaseId) ??
        d.normalizedScore,
      rawValue: d.rawValue,
      sourceId: d.sourceId,
      valueStatus: "observed" as const,
    }));
    assertCiReleaseCompositeRow(composite, release.releaseId);
    const completeness = parsePublishedCiCompleteness(composite);

    // This endpoint surfaces `governmentClassification`, which still
    // carries the deprecated `structuralFamily` / `structuralSubtype`
    // fields (retired per the 2026-05-02 peer-grouping resolution,
    // sunset 2027-03-31). Attach the same Deprecation/Sunset/Link
    // headers + `meta.deprecations` block every sibling structural
    // surface uses (rankings, countries) so consumers get one
    // consistent sunset signal.
    return withIndexDispositionDeprecation(
      withStructuralFamilyDeprecation(
        apiResponse({
          data: shapeIndexCountryData({
            slug: jurisdiction.slug,
            name: jurisdiction.name,
            governmentClassification:
              jurisdiction.governmentClassification ?? null,
            quarter: composite.quarter,
            vintageLabel: composite.vintageLabel,
            score: composite.score,
            scoreLower: composite.scoreLower,
            scoreUpper: composite.scoreUpper,
            completenessFlag: completeness.completenessFlag,
            rank: composite.rank,
            totalRanked: composite.totalRanked,
            isPartial: composite.isPartial,
            missingDimensions: completeness.missingDimensions,
            dimensionsAvailable: completeness.dimensionsAvailable,
            methodologyVersion: composite.methodologyVersion,
            dimensions,
          }),
          meta: {
            methodology: CI_METHODOLOGY_META,
            release: publicCiReleaseIdentity(release),
            series: release.series,
            components: publicCiPublicationComponents(release, {
              jurisdiction: "live_current",
              taxonomy: "live_current",
            }),
            deprecations: STRUCTURAL_FAMILY_DEPRECATION_META.deprecations,
          },
        }),
      ),
    );
  } catch (e) {
    console.error("API /v1/index/[country_slug] error:", e);
    if (isCiReleaseConsistencyError(e)) {
      return withIndexDispositionDeprecation(
        withStructuralFamilyDeprecation(
          apiError(
            "The requested release is temporarily unavailable.",
            503,
            "RELEASE_INCONSISTENT",
          ),
        ),
      );
    }
    return withIndexDispositionDeprecation(
      withStructuralFamilyDeprecation(apiError("Internal server error", 500)),
    );
  }
}

export async function OPTIONS() {
  return withIndexDispositionDeprecation(corsOptions());
}
