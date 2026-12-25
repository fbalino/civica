import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";

import type { CountryElections } from "@/lib/country/elections";
import { postsOver } from "@/lib/country/top-posts";
import { db } from "@/lib/db";
import { getElectionOutlooks } from "@/lib/db/queries-election-outlook";
import { getFactbookGovernmentTexts } from "@/lib/db/queries-factbook-government";
import { resultRows } from "@/lib/db/rows";
import { CABINET_ROSTER_PREDICATE, CIA_ROSTER_SOURCE_ID, isCabinetRosterStale } from "@/lib/factbook/cabinet-roster";

/**
 * The part of a country's page that changes with the day alone. A vote goes
 * from ahead to due, a term ends, and a cabinet list grows old without a row
 * of the database changing. Most of those dates stand in the text of the CIA
 * World Factbook, which only the page's own functions can read, so the nightly
 * job asks them what they say today and compares that with the last rebuild.
 *
 * Whatever else on a country page comes to depend on today's date belongs here.
 */
export interface DatedReading {
  elections: CountryElections;
  /** The Factbook's Government section, or the lines on the two highest posts. */
  government: unknown;
  /** The day printed on the cabinet list. */
  rosterUpdated: string | null;
}

/** What the pages of one country say on a day (YYYY-MM-DD), as a digest. */
export function readingOn({ elections: { held, passed, ahead, termOver, lapsed, quoted }, government, rosterUpdated }: DatedReading, today: string): string {
  const said = [held, passed, ahead, termOver, lapsed, quoted, postsOver(government, today), isCabinetRosterStale(rosterUpdated, new Date(`${today}T12:00:00Z`))];
  return createHash("md5").update(JSON.stringify(said)).digest("hex");
}

/** The reading of every country, by jurisdiction id. */
export async function readCountryReadings(today: string): Promise<Map<string, string>> {
  const [outlooks, governments, rosters] = await Promise.all([
    getElectionOutlooks({ today }),
    getFactbookGovernmentTexts(),
    db.execute(sql`
      SELECT b.jurisdiction_id, min(s.object_value) AS updated
      FROM statements s
      JOIN government_bodies b ON s.subject_table = 'government_bodies' AND s.subject_id = b.id
      WHERE b.branch = 'executive' AND s.predicate = ${CABINET_ROSTER_PREDICATE} AND s.source_id = ${CIA_ROSTER_SOURCE_ID}
      GROUP BY b.jurisdiction_id`),
  ]);
  const updated = new Map(resultRows(rosters).map((row) => [String(row.jurisdiction_id), String(row.updated)]));
  return new Map([...outlooks].map(([id, elections]) => [id, readingOn({ elections, government: governments.get(id)?.government, rosterUpdated: updated.get(id) ?? null }, today)]));
}
