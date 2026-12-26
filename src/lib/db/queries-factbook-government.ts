import { and, eq, inArray, sql } from "drizzle-orm";

import { CHAMBER_FIELDS } from "@/lib/legislatures/factbook-chambers";
import { db } from "./index";
import { countryFactbookSections } from "./schema";

const field = (group: string, name: string) =>
  sql<string | null>`${countryFactbookSections.sectionData} -> ${group}::text -> ${name}::text ->> 'text'`;

const LAST_VOTE = "most recent election date";

/** The whole Government section of one place, as stored. */
export async function getFactbookGovernment(jurisdictionId: string): Promise<unknown> {
  const [section] = await db
    .select({ government: countryFactbookSections.sectionData })
    .from(countryFactbookSections)
    .where(and(eq(countryFactbookSections.jurisdictionId, jurisdictionId), eq(countryFactbookSections.sectionName, "government")))
    .limit(1);
  return section?.government ?? null;
}

export interface FactbookGovernmentText {
  /** What it says of the seats of the only or lower chamber. */
  seats: string | null;
  /** Its lines on the two top offices and on the last votes, in the shape `postOf` and `votedBetween` read. */
  government: Readonly<Record<string, Readonly<Record<string, string | null>>>>;
}

/**
 * Who the CIA World Factbook names for a country's two top offices, and what
 * it says of the seats of its only or lower chamber, by jurisdiction id. Only
 * these fields leave the database: the whole section is long.
 */
export async function getFactbookGovernmentTexts(ids?: readonly string[]): Promise<Map<string, FactbookGovernmentText>> {
  const rows = await db
    .select({
      jurisdictionId: countryFactbookSections.jurisdictionId,
      headOfState: field("Executive branch", "chief of state"),
      headOfGovernment: field("Executive branch", "head of government"),
      executiveVote: field("Executive branch", LAST_VOTE),
      results: field("Executive branch", "election results"),
      singleVote: field("Legislative branch", LAST_VOTE),
      lowerVote: field("Legislative branch - lower chamber", LAST_VOTE),
      single: field("Legislative branch", "number of seats"),
      lower: field("Legislative branch - lower chamber", "number of seats"),
    })
    .from(countryFactbookSections)
    .where(and(eq(countryFactbookSections.sectionName, "government"), ids && inArray(countryFactbookSections.jurisdictionId, [...ids])));
  return new Map(
    rows.map(({ jurisdictionId, headOfState, headOfGovernment, executiveVote, results, singleVote, lowerVote, single, lower }) => [
      jurisdictionId,
      { seats: lower ?? single, government: {
        "Executive branch": { "chief of state": headOfState, "head of government": headOfGovernment, [LAST_VOTE]: executiveVote, "election results": results },
        "Legislative branch": { [LAST_VOTE]: singleVote },
        "Legislative branch - lower chamber": { [LAST_VOTE]: lowerVote },
      } },
    ]),
  );
}

const CHAMBER_HEADINGS = ["Legislative branch", "Legislative branch - lower chamber", "Legislative branch - upper chamber"] as const;

/** The lines that `contradictedVotes` reads, by jurisdiction id: who holds the two top offices, and the last vote for them and for each chamber. */
export async function getFactbookLastVotes(ids?: readonly string[]): Promise<Map<string, unknown>> {
  if (ids?.length === 0) return new Map();
  const lines = [["Executive branch", ["chief of state", "head of government", LAST_VOTE]], ...CHAMBER_HEADINGS.map((heading) => [heading, ["legislature name", "chamber name", "number of seats", LAST_VOTE]] as const)] as const;
  const government = sql<Record<string, Record<string, string | null>>>`jsonb_build_object(${sql.join(
    lines.flatMap(([heading, names]) => [sql`${heading}::text`, sql`jsonb_build_object(${sql.join(names.flatMap((name) => [sql`${name}::text`, field(heading, name)]), sql`, `)})`]),
    sql`, `,
  )})`;
  const rows = await db
    .select({ jurisdictionId: countryFactbookSections.jurisdictionId, government })
    .from(countryFactbookSections)
    .where(and(eq(countryFactbookSections.sectionName, "government"), ids && inArray(countryFactbookSections.jurisdictionId, [...ids])));
  return new Map(rows.map((row) => [row.jurisdictionId, row.government]));
}

/** The lines that `factbookChamberLines` reads, by jurisdiction id, in the shape of the section they come from. */
const chamberLines = sql<Record<string, Record<string, unknown>>>`jsonb_build_object(${sql.join(
  [...Map.groupBy(CHAMBER_FIELDS, ([heading]) => heading)].flatMap(([heading, fields]) => [
    sql`${heading}::text`,
    sql`jsonb_build_object(${sql.join(fields.flatMap(([, name]) => [sql`${name}::text`, sql`${countryFactbookSections.sectionData} -> ${heading}::text -> ${name}::text`]), sql`, `)})`,
  ]),
  sql`, `,
)})`;

export async function getFactbookChamberTexts(ids?: readonly string[]): Promise<Map<string, unknown>> {
  const rows = await db
    .select({ jurisdictionId: countryFactbookSections.jurisdictionId, government: chamberLines })
    .from(countryFactbookSections)
    .where(and(eq(countryFactbookSections.sectionName, "government"), ids && inArray(countryFactbookSections.jurisdictionId, [...ids])));
  return new Map(rows.map(({ jurisdictionId, government }) => [jurisdictionId, government]));
}
