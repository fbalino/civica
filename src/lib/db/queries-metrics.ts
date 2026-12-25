import { sql } from "drizzle-orm";
import { getGovernmentTaxonomyGroupingLabel, type GovernmentTaxonomyLens } from "@/lib/government-taxonomy";
import { getMaterialMetricPeerCohort, materialPeerBand } from "@/lib/peer-grouping/material-metric-cohort";
import { buildGovernmentClassificationMap } from "./government-taxonomy";
import { db } from "./index";
import { jurisdictions } from "./schema";
import { resultRows } from "./rows";

export async function getMetricStripData(
  metricId: string,
  year: number,
  govTypes?: string[],
  taxonomy: GovernmentTaxonomyLens = "raw",
  regions?: string[],
) {
  const result = await db.execute(sql`
    SELECT DISTINCT ON (cm.jurisdiction_id)
      cm.jurisdiction_id        AS "countryId",
      j.name                    AS "countryName",
      j.continent               AS "continent",
      j.government_type         AS "govType",
      j.government_type_detail  AS "governmentTypeDetail",
      j.slug                    AS "slug",
      j.iso2                    AS "iso2",
      j.iso3                    AS "iso3",
      cm.value,
      cm.rank,
      cm.total_ranked           AS "totalRanked",
      cm.year                   AS "asOfYear",
      (cm.year < ${year - 5})   AS "isStale"
    FROM country_metrics cm
    JOIN jurisdictions j ON cm.jurisdiction_id = j.id
    WHERE cm.metric_id = ${metricId}
      AND cm.year <= ${year}
      AND j.type = 'sovereign_state'
      AND j.government_type IS NOT NULL
    ORDER BY cm.jurisdiction_id, cm.year DESC
  `);

  const rows = resultRows(result);
  const typedRows = rows as Array<{
    countryId: string;
    countryName: string;
    continent?: string | null;
    govType: string;
    governmentTypeDetail?: string | null;
    slug?: string | null;
    iso2?: string | null;
    iso3?: string | null;
    value: number;
    rank: number | null;
    totalRanked: number | null;
    asOfYear: number;
    isStale: boolean;
  }>;

  const classificationMap = await buildGovernmentClassificationMap(
    typedRows.map((row) => ({
      id: row.countryId,
      slug: row.slug ?? null,
      iso3: row.iso3 ?? null,
      governmentType: row.govType ?? null,
      governmentTypeDetail: row.governmentTypeDetail ?? null,
    })),
  );

  const filtered = typedRows
    .map((row) => {
      const classification = classificationMap.get(row.countryId) ?? null;
      const groupedGovType = classification
        ? getGovernmentTaxonomyGroupingLabel(classification, taxonomy)
        : row.govType;
      return {
        ...row,
        govType: groupedGovType,
        governmentClassification: classification,
      };
    })
    .filter((row) =>
      govTypes && govTypes.length > 0 ? govTypes.includes(row.govType) : true,
    )
    .filter((row) =>
      regions && regions.length > 0
        ? row.continent != null && regions.includes(row.continent)
        : true,
    )
    .sort(
      (a, b) =>
        a.govType.localeCompare(b.govType) || Number(a.value) - Number(b.value),
    );

  return filtered;
}

function quantile(sortedValues: number[], percentile: number): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];
  const index = (sortedValues.length - 1) * percentile;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sortedValues[lower];
  const weight = index - lower;
  return sortedValues[lower] * (1 - weight) + sortedValues[upper] * weight;
}

export function buildGovTypeStripBands(
  rows: Array<{ govType: string; value: number }>,
) {
  const grouped = new Map<string, number[]>();

  for (const row of rows) {
    if (!Number.isFinite(row.value)) continue;
    const values = grouped.get(row.govType) ?? [];
    values.push(Number(row.value));
    grouped.set(row.govType, values);
  }

  return [...grouped.entries()]
    .map(([govType, values]) => {
      const sorted = [...values].sort((a, b) => a - b);
      const q1 = quantile(sorted, 0.25);
      const median = quantile(sorted, 0.5);
      const q3 = quantile(sorted, 0.75);
      return {
        govType,
        count: sorted.length,
        median,
        q1,
        q3,
        iqr: q3 - q1,
        min: sorted[0] ?? 0,
        max: sorted[sorted.length - 1] ?? 0,
      };
    })
    .sort((a, b) => a.govType.localeCompare(b.govType));
}

export async function getCountryOutcomes(jurisdictionId: string, year: number) {
  const countryData = await db.execute(sql`
    SELECT DISTINCT ON (cm.metric_id)
      cm.metric_id              AS "metricId",
      md.name,
      md.category,
      md.unit,
      md.higher_is_better       AS "higherIsBetter",
      cm.value,
      cm.year                   AS "asOfYear",
      cm.rank,
      cm.total_ranked           AS "totalRanked",
      (cm.year < ${year - 5})   AS "isStale"
    FROM country_metrics cm
    JOIN metric_definitions md ON cm.metric_id = md.id
    WHERE cm.jurisdiction_id = ${jurisdictionId}
      AND cm.year <= ${year}
      AND cm.value_status = 'observed'
      AND cm.value IS NOT NULL
    ORDER BY cm.metric_id, cm.year DESC
  `);
  const rows = (resultRows(countryData)) as Array<{
    metricId: string;
    value: number;
  }>;
  const metrics = rows.filter(
    (row) => typeof row.metricId === "string" && Number.isFinite(row.value),
  );
  const cohorts = await Promise.all(
    metrics.map((metric) =>
      getMaterialMetricPeerCohort({
        jurisdictionId,
        metricId: metric.metricId,
        year,
      }),
    ),
  );
  const peerBands = cohorts.flatMap((cohort) => {
    if (!cohort) return [];
    const band = materialPeerBand(cohort);
    return band ? [{ metricId: cohort.metricId, ...band }] : [];
  });

  return { metrics, peerBands, peerDomain: "material" as const };
}

// --- Civica Index queries ---
