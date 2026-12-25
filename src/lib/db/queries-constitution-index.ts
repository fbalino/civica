import { eq, isNotNull, sql } from "drizzle-orm";
import { db } from "./index";
import { readerNameColumn } from "./reader-name";
import { constitutions, jurisdictions } from "./schema";

/** A country whose constitution is fully indexed (has structured articles). */
export interface IndexedConstitutionCountry {
  slug: string;
  name: string;
  iso2: string | null;
  iso3: string | null;
  /** Year the constitution was enacted (null if unknown). */
  year: number | null;
  /** Year of the most recent amendment Constitute tracked (null if none). */
  yearUpdated: number | null;
}

/**
 * The set of jurisdictions with a fully-indexed constitution (structured
 * articles present). ~186 of 253. Ordered by population desc then name here;
 * the constitution page re-sorts alphabetically for display, so this ordering
 * is only the raw fetch order. Returns [] on error unless `throwOnError` is
 * requested by a caller that must distinguish outage from a genuine empty set.
 */
export async function getIndexedConstitutionCountries(
  options: {
    throwOnError?: boolean;
  } = {},
): Promise<IndexedConstitutionCountry[]> {
  try {
    const rows = await db
      .select({
        slug: jurisdictions.slug,
        name: readerNameColumn,
        iso2: jurisdictions.iso2,
        iso3: jurisdictions.iso3,
        year: constitutions.year,
        yearUpdated: constitutions.yearUpdated,
      })
      .from(constitutions)
      .innerJoin(
        jurisdictions,
        eq(constitutions.jurisdictionId, jurisdictions.id),
      )
      .where(isNotNull(constitutions.structuredArticles))
      .orderBy(
        sql`${jurisdictions.population} DESC NULLS LAST`,
        readerNameColumn,
      );
    return rows;
  } catch (err) {
    console.error(
      "[queries-constitution-index] getIndexedConstitutionCountries:",
      err,
    );
    if (options.throwOnError) throw err;
    return [];
  }
}
