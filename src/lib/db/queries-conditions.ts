import { sql } from "drizzle-orm";
import { z } from "zod";
import {
  CONDITIONS_ALIGNMENT_STATUSES,
  CONDITIONS_DIMENSIONS,
  CURRENT_CONDITIONS_METHODOLOGY_VERSION,
} from "@/lib/conditions/contract";
import {
  buildConditionsPublicRelease,
  buildConditionsReleaseSlice,
  selectConditionsPublicRelease,
  type ConditionsPublicComponent,
  type ConditionsPublicRelease,
  type ConditionsPublicReleaseHeader,
  type ConditionsReleaseSlice,
  type ConditionsStoredCalculation,
} from "@/lib/conditions/public-release";
import { readerNameOf } from "./reader-name";
import { db } from "./index";
import { parseRows, resultRows, toIso } from "./rows";
import { sharedRead } from "./shared-read";

const releaseRow = z.object({
  releaseId: z.string(),
  methodologyVersion: z.string(),
  manifestSha256: z.string(),
  createdAt: z.union([z.string(), z.date()]),
});

const calculationRow = z.object({
  calculationKey: z.string(),
  releaseId: z.string(),
  jurisdictionId: z.string(),
  countryName: z.string(),
  countrySlug: z.string(),
  countryIso3: z.string().nullable(),
  dimension: z.enum(CONDITIONS_DIMENSIONS),
  alignmentPolicy: z.string(),
  alignmentStatus: z.enum(CONDITIONS_ALIGNMENT_STATUSES),
  referenceYear: z.number().nullable(),
  normalizedScore: z.number().nullable(),
  rawValue: z.number().nullable(),
  scoreTransformationId: z.string().nullable(),
  scoreSourceId: z.string().nullable(),
  scoreSourceName: z.string().nullable(),
  scoreIndicatorId: z.string().nullable(),
  scoreUpstreamRelease: z.string().nullable(),
  scoreLicenseUrl: z.string().nullable(),
});

const componentRow = z.object({
  calculationKey: z.string(),
  componentId: z.string(),
  nativeValue: z.number().nullable(),
  nativeUnit: z.string(),
  referenceYear: z.number().nullable(),
  valueStatus: z.string(),
  valueStatusReason: z.string().nullable(),
  inclusionDecision: z.string(),
  sourceId: z.string(),
  sourceName: z.string().nullable(),
  indicatorId: z.string(),
  upstreamRelease: z.string(),
  licenseUrl: z.string(),
  transformationId: z.string(),
});

/** Every stored release header, newest first. Releases are immutable. */
export const getConditionsReleaseHeaders = sharedRead(async (): Promise<
  ConditionsPublicReleaseHeader[]
> => {
  const result = await db.execute(sql`
    SELECT id AS "releaseId", methodology_version AS "methodologyVersion",
      manifest_sha256 AS "manifestSha256", created_at AS "createdAt"
    FROM civica_conditions_releases
    ORDER BY created_at DESC, id DESC
  `);
  return parseRows(result, releaseRow).map((row) => {
    const createdAt = toIso(row.createdAt);
    if (!createdAt) {
      throw new Error(`Conditions release ${row.releaseId} has an invalid creation time`);
    }
    return { ...row, createdAt };
  });
});

/**
 * The stored calculations of one release, each with its own components, for
 * every sovereign state or only the named jurisdictions.
 */
async function readReleaseCalculations(
  releaseId: string,
  jurisdictionIds?: readonly string[],
): Promise<ConditionsStoredCalculation[]> {
  const scope = jurisdictionIds
    ? sql`AND calculation.jurisdiction_id IN ${[...jurisdictionIds]}`
    : sql``;
  const [calculationResult, componentResult] = await Promise.all([
    db.execute(sql`
      SELECT
        calculation.calculation_key AS "calculationKey",
        calculation.release_id AS "releaseId",
        calculation.jurisdiction_id AS "jurisdictionId",
        ${readerNameOf("jurisdiction")} AS "countryName",
        jurisdiction.slug AS "countrySlug",
        jurisdiction.iso3 AS "countryIso3",
        calculation.dimension,
        calculation.alignment_policy AS "alignmentPolicy",
        calculation.alignment_status AS "alignmentStatus",
        calculation.reference_year AS "referenceYear",
        score.normalized_score AS "normalizedScore",
        score.raw_value AS "rawValue",
        score.transformation_id AS "scoreTransformationId",
        score.source_id AS "scoreSourceId",
        scoreSource.name AS "scoreSourceName",
        score.indicator_id AS "scoreIndicatorId",
        score.upstream_release AS "scoreUpstreamRelease",
        score.license_url AS "scoreLicenseUrl"
      FROM civica_conditions_calculations calculation
      INNER JOIN jurisdictions jurisdiction
        ON jurisdiction.id = calculation.jurisdiction_id
      LEFT JOIN civica_conditions_scores score
        ON score.calculation_key = calculation.calculation_key
        AND score.release_id = ${releaseId}
      LEFT JOIN sources scoreSource ON scoreSource.id = score.source_id
      WHERE calculation.release_id = ${releaseId}
        AND jurisdiction.type = 'sovereign_state'
        ${scope}
      ORDER BY jurisdiction.name, calculation.dimension
    `),
    db.execute(sql`
      SELECT
        component.calculation_key AS "calculationKey",
        component.component_id AS "componentId",
        component.native_value AS "nativeValue",
        component.native_unit AS "nativeUnit",
        component.reference_year AS "referenceYear",
        component.value_status AS "valueStatus",
        component.value_status_reason AS "valueStatusReason",
        component.inclusion_decision AS "inclusionDecision",
        component.source_id AS "sourceId",
        source.name AS "sourceName",
        component.indicator_id AS "indicatorId",
        component.upstream_release AS "upstreamRelease",
        component.license_url AS "licenseUrl",
        component.transformation_id AS "transformationId"
      FROM civica_conditions_components component
      INNER JOIN civica_conditions_calculations calculation
        ON calculation.calculation_key = component.calculation_key
      LEFT JOIN sources source ON source.id = component.source_id
      INNER JOIN jurisdictions jurisdiction
        ON jurisdiction.id = calculation.jurisdiction_id
      WHERE calculation.release_id = ${releaseId}
        AND jurisdiction.type = 'sovereign_state'
        ${scope}
      ORDER BY component.calculation_key, component.component_id
    `),
  ]);

  const componentsByCalculation = new Map<string, ConditionsPublicComponent[]>();
  for (const { calculationKey, ...component } of parseRows(
    componentResult,
    componentRow,
  )) {
    const components = componentsByCalculation.get(calculationKey);
    if (components) components.push(component);
    else componentsByCalculation.set(calculationKey, [component]);
  }
  return parseRows(calculationResult, calculationRow).map((calculation) => ({
    ...calculation,
    components: componentsByCalculation.get(calculation.calculationKey) ?? [],
  }));
}

/**
 * ATL-029 public Conditions read. Every row is selected through one immutable
 * release header; callers never mix the latest score of each dimension.
 * Components stay attached to their calculation so absent/refused inputs are
 * visible instead of disappearing behind a generic country-metric fallback.
 */
export async function getConditionsPublicRelease(
  requestedReleaseId?: string | null,
): Promise<ConditionsPublicRelease | null> {
  const release = selectConditionsPublicRelease(
    await getConditionsReleaseHeaders(),
    requestedReleaseId,
  );
  if (!release) return null;
  return buildConditionsPublicRelease({
    release,
    calculations: await readReleaseCalculations(release.releaseId),
  });
}

/**
 * The current release for a few named jurisdictions (a country panel or a
 * comparison). It carries no coverage counts, because those describe the
 * whole release.
 */
export async function getConditionsForJurisdictions(
  jurisdictionIds: readonly string[],
): Promise<ConditionsReleaseSlice | null> {
  const release = selectConditionsPublicRelease(
    await getConditionsReleaseHeaders(),
  );
  if (!release) return null;
  return buildConditionsReleaseSlice({
    release,
    calculations:
      jurisdictionIds.length > 0
        ? await readReleaseCalculations(release.releaseId, jurisdictionIds)
        : [],
  });
}

const extremeRow = z.object({
  releaseId: z.string(),
  componentId: z.string(),
  referenceYear: z.number(),
  low: z.number(),
  lowName: z.string(),
  high: z.number(),
  highName: z.string(),
  /** States with a figure for that year. */
  states: z.number(),
});

/** The lowest and the highest sovereign state on one figure in one year of a release. */
export type ConditionsExtremes = z.infer<typeof extremeRow>;

/**
 * The ends of each figure among all sovereign states, to place one country
 * between them. Releases never change, so a cached country page stays right.
 */
export const getConditionsExtremes = sharedRead(async (): Promise<ConditionsExtremes[]> => {
  const result = await db.execute(sql`
    SELECT calculation.release_id AS "releaseId",
      component.component_id AS "componentId",
      component.reference_year AS "referenceYear",
      min(component.native_value) AS "low",
      (array_agg(jurisdiction.name ORDER BY component.native_value ASC, jurisdiction.name))[1] AS "lowName",
      max(component.native_value) AS "high",
      (array_agg(jurisdiction.name ORDER BY component.native_value DESC, jurisdiction.name))[1] AS "highName",
      count(*)::int AS "states"
    FROM civica_conditions_components component
    INNER JOIN civica_conditions_calculations calculation
      ON calculation.calculation_key = component.calculation_key
    INNER JOIN jurisdictions jurisdiction
      ON jurisdiction.id = calculation.jurisdiction_id
    WHERE jurisdiction.type = 'sovereign_state'
      AND component.native_value IS NOT NULL
      AND component.reference_year IS NOT NULL
    GROUP BY 1, 2, 3
  `);
  return parseRows(result, extremeRow);
});

/**
 * The non-display Conditions ledger. It retains every native component and
 * refusal/missing decision so researchers can inspect a score without
 * inferring its reference year from a newest available input.
 */
export async function getCivicaConditionsComponentLedger(
  jurisdictionId: string,
  methodologyVersion: string = CURRENT_CONDITIONS_METHODOLOGY_VERSION,
) {
  const result = await db.execute(sql`
    SELECT
      ccal.calculation_key AS "calculationKey",
      ccal.dimension,
      ccal.alignment_policy AS "alignmentPolicy",
      ccal.alignment_status AS "alignmentStatus",
      ccal.reference_year AS "referenceYear",
      component.component_id AS "componentId",
      component.native_value AS "nativeValue",
      component.native_unit AS "nativeUnit",
      component.reference_year AS "componentReferenceYear",
      component.value_status AS "valueStatus",
      component.value_status_reason AS "valueStatusReason",
      component.inclusion_decision AS "inclusionDecision",
      component.source_id AS "sourceId",
      component.indicator_id AS "indicatorId",
      component.upstream_release AS "upstreamRelease",
      component.artifact_hash AS "artifactHash",
      component.license_url AS "licenseUrl",
      component.transformation_id AS "transformationId",
      source.name AS "sourceName"
    FROM civica_conditions_calculations ccal
    INNER JOIN civica_conditions_components component
      ON component.calculation_key = ccal.calculation_key
    LEFT JOIN sources source ON source.id = component.source_id
    WHERE ccal.jurisdiction_id = ${jurisdictionId}
      AND ccal.methodology_version = ${methodologyVersion}
    ORDER BY ccal.dimension, ccal.created_at DESC, component.component_id
  `);
  return resultRows(result) as Array<{
    calculationKey: string;
    dimension: string;
    alignmentPolicy: string;
    alignmentStatus: string;
    referenceYear: number | null;
    componentId: string;
    nativeValue: number | null;
    nativeUnit: string;
    componentReferenceYear: number | null;
    valueStatus: string;
    valueStatusReason: string | null;
    inclusionDecision: string;
    sourceId: string;
    indicatorId: string;
    upstreamRelease: string;
    artifactHash: string;
    licenseUrl: string;
    transformationId: string;
    sourceName: string | null;
  }>;
}
