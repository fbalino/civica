import { sql } from "drizzle-orm";
import {
  buildGovernmentClassification,
  DEFAULT_GOVERNMENT_TAXONOMY_VERSION,
  type GovernmentClassification,
  type GovernmentTaxonomyLens,
} from "@/lib/government-taxonomy";
import type { AtlasReadSelection } from "@/lib/factbook/read-selection";
import { db } from "./index";
import { governmentTaxonomies, jurisdictions } from "./schema";

export interface JurisdictionTaxonomyInput {
  id: string;
  slug?: string | null;
  iso3?: string | null;
  governmentType?: string | null;
  governmentTypeDetail?: string | null;
}

export async function getGovernmentTaxonomyRowsByJurisdictionIds(
  jurisdictionIds: string[],
  taxonomyVersion = DEFAULT_GOVERNMENT_TAXONOMY_VERSION,
) {
  if (jurisdictionIds.length === 0) {
    return new Map<
      string,
      typeof governmentTaxonomies.$inferSelect
    >();
  }

  const rows = await db
    .select()
    .from(governmentTaxonomies)
    .where(
      sql`${governmentTaxonomies.taxonomyVersion} = ${taxonomyVersion}
        AND ${governmentTaxonomies.jurisdictionId} IN ${jurisdictionIds}`,
    );

  return new Map(rows.map((row) => [row.jurisdictionId, row]));
}

export async function buildGovernmentClassificationMap(
  rows: JurisdictionTaxonomyInput[],
  taxonomyVersion = DEFAULT_GOVERNMENT_TAXONOMY_VERSION,
) {
  const taxonomyRows = await getGovernmentTaxonomyRowsByJurisdictionIds(
    rows.map((row) => row.id),
    taxonomyVersion,
  );

  return new Map<string, GovernmentClassification>(
    rows.map((row) => [
      row.id,
      buildGovernmentClassification(
        {
          slug: row.slug ?? null,
          iso3: row.iso3 ?? null,
          governmentType: row.governmentType ?? null,
          governmentTypeDetail: row.governmentTypeDetail ?? null,
        },
        (() => {
          const taxonomyRow = taxonomyRows.get(row.id);
          if (!taxonomyRow) return null;
          return {
            ...taxonomyRow,
            provenance:
              (taxonomyRow.provenance as Record<string, unknown> | null | undefined) ??
              null,
          };
        })(),
      ),
    ]),
  );
}

export type ExtendedTaxonomy =
  | GovernmentTaxonomyLens
  | "region"
  | "income"
  | "vdem"
  | "cgv"
  | "monarchy";

export const PEER_LENS_FACT_KEY: Partial<Record<ExtendedTaxonomy, string>> = {
  region: "world_bank_region",
  income: "world_bank_income_group",
  vdem: "vdem_row",
  monarchy: "monarchy_status",
};

/**
 * Shared SQL predicate for filtering jurisdictions by a peer-grouping lens.
 * Always pins `government_taxonomies.taxonomy_version` for the `cgv` lens so
 * older taxonomy versions cannot leak into current filter results.
 */
export function buildPeerLensCondition(
  taxonomy: ExtendedTaxonomy,
  value: string,
  selection: AtlasReadSelection,
  taxonomyVersion = DEFAULT_GOVERNMENT_TAXONOMY_VERSION,
) {
  if (taxonomy === "cgv") {
    return sql`EXISTS (
      SELECT 1 FROM government_taxonomies gt
      WHERE gt.jurisdiction_id = ${jurisdictions.id}
        AND gt.taxonomy_version = ${taxonomyVersion}
        AND gt.regime_type_cgv = ${value}
    )`;
  }
  const factKey = PEER_LENS_FACT_KEY[taxonomy];
  if (!factKey) return null;
  if (selection.mode === "vintage") {
    return sql`EXISTS (
      SELECT 1 FROM country_fact_vintages v
      WHERE v.jurisdiction_id = ${jurisdictions.id}
        AND v.fact_key = ${factKey}
        AND v.vintage_label = ${selection.asOf}
        AND v.value_text = ${value}
    )`;
  }
  return sql`EXISTS (
    SELECT 1 FROM country_facts cf
    WHERE cf.jurisdiction_id = ${jurisdictions.id}
      AND cf.fact_key = ${factKey}
      AND cf.status = 'active'
      AND cf.fact_value = ${value}
  )`;
}
