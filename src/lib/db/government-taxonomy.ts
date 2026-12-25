import { sql } from "drizzle-orm";
import {
  buildGovernmentClassification,
  DEFAULT_GOVERNMENT_TAXONOMY_VERSION,
  type GovernmentClassification,
} from "@/lib/government-taxonomy";
import { db } from "./index";
import { governmentTaxonomies } from "./schema";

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
