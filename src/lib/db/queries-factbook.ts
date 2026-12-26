import { cache } from "react";
import { eq, and, asc, sql } from "drizzle-orm";
import { db } from "./index";
import { countryFactbookSections, countryFacts } from "./schema";

/** Read once for a page: its masthead and its body both use it. */
export const getFactbookSections = cache(async (jurisdictionId: string) =>
  db
    .select()
    .from(countryFactbookSections)
    .where(eq(countryFactbookSections.jurisdictionId, jurisdictionId))
    .orderBy(asc(countryFactbookSections.displayOrder)),
);

/** The Factbook's Government section from the shared per-render sections read. */
export const getFactbookGovernmentSection = cache(
  async (jurisdictionId: string): Promise<unknown> => {
    const sections = await getFactbookSections(jurisdictionId);
    return (
      sections.find(({ sectionName }) => sectionName === "government")
        ?.sectionData ?? null
    );
  },
);

export async function getCountryFacts(
  jurisdictionId: string,
  category?: string,
) {
  const query = db
    .select()
    .from(countryFacts)
    .where(
      category
        ? sql`${countryFacts.jurisdictionId} = ${jurisdictionId} AND ${countryFacts.category} = ${category}`
        : eq(countryFacts.jurisdictionId, jurisdictionId),
    );
  return query;
}

interface AlmanacFilterFacts {
  region: string | null;
  incomeGroup: string | null;
  regimeType: string | null;
}

/**
 * Batch filter facts for the `/country` almanac index.
 *
 * Returns, keyed by jurisdiction id, the three Phase F peer-grouping
 * canonical facts used as list filters. All values are the human-readable canonical strings
 * ("North America", "High income", "Liberal Democracy") straight off the
 * active `country_facts` rows — no snake_case slugs (see
 * `lens-metadata.ts`).
 *
 * One pass over the whole listed set (~200 sovereign states) — cheap
 * enough to run in the landing's server component. Provenance-free by
 * design: this is a hot list path, not a citation-bearing surface (a
 * stale filter value only mis-buckets a card, never mis-cites a fact).
 */
export async function getAlmanacFilterFacts(): Promise<{
  facts: Record<string, AlmanacFilterFacts>;
  /** The edition the V-Dem classes come from, as stored. */
  regimeEdition: string | null;
}> {
  const out: Record<string, AlmanacFilterFacts> = {};
  let regimeEdition: string | null = null;

  const ensure = (id: string) => {
    let entry = out[id];
    if (!entry) {
      entry = { region: null, incomeGroup: null, regimeType: null };
      out[id] = entry;
    }
    return entry;
  };

  // Peer-grouping canonical facts — active rows only. The fact-keys
  // mirror PEER_GROUPING_FACT_KEYS in src/lib/peer-grouping/index.ts.
  const factRows = await db
    .select({
      jurisdictionId: countryFacts.jurisdictionId,
      factKey: countryFacts.factKey,
      factValue: countryFacts.factValue,
      edition: countryFacts.upstreamVintageLabel,
    })
    .from(countryFacts)
    .where(
      and(
        sql`${countryFacts.status} = 'active'`,
        sql`${countryFacts.factKey} IN ('world_bank_region', 'world_bank_income_group', 'vdem_row')`,
      ),
    );

  for (const row of factRows) {
    if (!row.factValue) continue;
    const entry = ensure(row.jurisdictionId);
    if (row.factKey === "world_bank_region") entry.region = row.factValue;
    else if (row.factKey === "world_bank_income_group")
      entry.incomeGroup = row.factValue;
    else if (row.factKey === "vdem_row") {
      entry.regimeType = row.factValue;
      regimeEdition ??= row.edition;
    }
  }

  return { facts: out, regimeEdition };
}
