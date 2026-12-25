import { eq, desc, sql } from "drizzle-orm";
import { db } from "./index";
import { readerNameColumn } from "./reader-name";
import { jurisdictions, countryFacts } from "./schema";

export async function getDemocracyScores(jurisdictionId: string) {
  const jurisdiction = await db
    .select({
      democracyIndex: jurisdictions.democracyIndex,
      continent: jurisdictions.continent,
    })
    .from(jurisdictions)
    .where(eq(jurisdictions.id, jurisdictionId))
    .limit(1);

  const freedomHouseFacts = await db
    .select({
      factKey: countryFacts.factKey,
      category: countryFacts.category,
      sourceId: countryFacts.sourceId,
      sourceUrl: countryFacts.sourceUrl,
      factValue: countryFacts.factValue,
      factValueNumeric: countryFacts.factValueNumeric,
      factUnit: countryFacts.factUnit,
      factYear: countryFacts.factYear,
      valueJson: countryFacts.valueJson,
      valueStatus: countryFacts.valueStatus,
      valueStatusReason: countryFacts.valueStatusReason,
      asOf: countryFacts.asOf,
      retrievedAt: countryFacts.retrievedAt,
      upstreamVintageLabel: countryFacts.upstreamVintageLabel,
      valueType: countryFacts.valueType,
    })
    .from(countryFacts)
    .where(
      sql`${countryFacts.jurisdictionId} = ${jurisdictionId}
        AND ${countryFacts.factKey} LIKE 'freedom_house%'
        AND ${countryFacts.status} = 'active'`,
    );

  return {
    democracyIndex: jurisdiction[0]?.democracyIndex ?? null,
    continent: jurisdiction[0]?.continent ?? null,
    freedomHouseFacts,
  };
}

export async function getRegionalDemocracyComparison(
  jurisdictionId: string,
  continent: string | null,
) {
  if (!continent) return [];
  return db
    .select({
      id: jurisdictions.id,
      name: readerNameColumn,
      slug: jurisdictions.slug,
      iso2: jurisdictions.iso2,
      democracyIndex: jurisdictions.democracyIndex,
    })
    .from(jurisdictions)
    .where(
      sql`${jurisdictions.continent} = ${continent} AND ${jurisdictions.type} = 'sovereign_state' AND ${jurisdictions.democracyIndex} IS NOT NULL`,
    )
    .orderBy(desc(jurisdictions.democracyIndex))
    .limit(20);
}
