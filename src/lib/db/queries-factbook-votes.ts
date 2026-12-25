import { eq, sql } from "drizzle-orm";

import type { FactbookVoteText } from "@/lib/elections/factbook-votes";
import { db } from "./index";
import { countryFactbookSections } from "./schema";

const BODIES = ["Legislative branch", "Legislative branch - lower chamber", "Legislative branch - upper chamber"] as const;

const field = (group: string, name: string) =>
  sql<string | null>`${countryFactbookSections.sectionData} -> ${group}::text -> ${name}::text ->> 'text'`;

/**
 * What the CIA World Factbook prints about each country's next elections, by
 * jurisdiction id. Only these fields leave the database: the whole section is
 * long.
 */
export async function getFactbookVoteTexts(): Promise<Map<string, FactbookVoteText>> {
  const chamber = (group: (typeof BODIES)[number]) => ({
    next: field(group, "expected date of next election"),
    seats: field(group, "number of seats"),
    name: field(group, "chamber name"),
  });
  const rows = await db
    .select({
      jurisdictionId: countryFactbookSections.jurisdictionId,
      executiveNext: field("Executive branch", "expected date of next election"),
      executiveProcess: field("Executive branch", "election/appointment process"),
      single: chamber(BODIES[0]),
      lower: chamber(BODIES[1]),
      upper: chamber(BODIES[2]),
    })
    .from(countryFactbookSections)
    .where(eq(countryFactbookSections.sectionName, "government"));
  return new Map(
    rows.map(({ jurisdictionId, executiveNext, executiveProcess, single, lower, upper }) => [
      jurisdictionId,
      { executive: { next: executiveNext, process: executiveProcess }, chambers: [single, lower, upper] },
    ]),
  );
}
