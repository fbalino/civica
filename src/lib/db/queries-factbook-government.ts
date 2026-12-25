import { eq, sql } from "drizzle-orm";

import type { FactbookHeadsText } from "@/lib/leaders/factbook-heads";
import { db } from "./index";
import { countryFactbookSections } from "./schema";

const field = (group: string, name: string) =>
  sql<string | null>`${countryFactbookSections.sectionData} -> ${group}::text -> ${name}::text ->> 'text'`;

/**
 * Who the CIA World Factbook names for each country's two top offices, and
 * what it says of the seats of its only or lower chamber, by jurisdiction id.
 * Only these fields leave the database: the whole section is long.
 */
export async function getFactbookGovernmentTexts(): Promise<Map<string, { seats: string | null; heads: FactbookHeadsText }>> {
  const rows = await db
    .select({
      jurisdictionId: countryFactbookSections.jurisdictionId,
      headOfState: field("Executive branch", "chief of state"),
      headOfGovernment: field("Executive branch", "head of government"),
      single: field("Legislative branch", "number of seats"),
      lower: field("Legislative branch - lower chamber", "number of seats"),
    })
    .from(countryFactbookSections)
    .where(eq(countryFactbookSections.sectionName, "government"));
  return new Map(
    rows.map(({ jurisdictionId, headOfState, headOfGovernment, single, lower }) => [
      jurisdictionId,
      { seats: lower ?? single, heads: { state: headOfState, government: headOfGovernment } },
    ]),
  );
}
