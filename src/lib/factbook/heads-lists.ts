import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { governmentBodies, jurisdictions, statements } from "@/lib/db/schema";
import { CABINET_ROSTER_PREDICATE, CIA_ROSTER_SOURCE_ID } from "./cabinet-roster";
import captured from "./heads-lists.captured.json";
import { LISTED_HEADS_PREDICATE, readHeads, type HeadsList } from "./listed-heads";

/**
 * Every list as the CIA published it on the day in the file (public domain).
 * It stands in for a country until the roster importer has stored that
 * country's own list, and never replaces a stored one that is as new.
 */
const CAPTURED = new Map<string, HeadsList>(Object.entries(captured.lists).map(([slug, list]) => [slug, { ...list, readOn: captured.readOn }]));

/** The later of the captured and the stored list of each country. */
export function latestLists(stored: Iterable<readonly [slug: string, list: HeadsList]>, own: ReadonlyMap<string, HeadsList> = CAPTURED): Map<string, HeadsList> {
  const latest = new Map(own);
  for (const [slug, list] of stored) if (list.listedOn >= (latest.get(slug)?.listedOn ?? "")) latest.set(slug, list);
  return latest;
}

/** Whom the CIA lists as heads of state and of government, by the country's slug. Without `slugs`, of every country. */
export async function getHeadsLists(slugs?: readonly string[]): Promise<Map<string, HeadsList>> {
  const rows = await db
    .select({ slug: jurisdictions.slug, predicate: statements.predicate, value: statements.objectValue, retrievedAt: statements.retrievedAt })
    .from(statements)
    .innerJoin(governmentBodies, eq(statements.subjectId, governmentBodies.id))
    .innerJoin(jurisdictions, eq(governmentBodies.jurisdictionId, jurisdictions.id))
    .where(
      and(
        eq(statements.subjectTable, "government_bodies"),
        eq(statements.sourceId, CIA_ROSTER_SOURCE_ID),
        inArray(statements.predicate, [LISTED_HEADS_PREDICATE, CABINET_ROSTER_PREDICATE]),
        eq(governmentBodies.branch, "executive"),
        slugs && inArray(jurisdictions.slug, [...slugs]),
      ),
    );
  return latestLists(
    [...Map.groupBy(rows, ({ slug }) => slug)].flatMap(([slug, own]) => {
      const listedOn = own.find(({ predicate }) => predicate === CABINET_ROSTER_PREDICATE)?.value;
      const stored = own.find(({ predicate }) => predicate === LISTED_HEADS_PREDICATE);
      const heads = stored && readHeads(stored.value);
      return listedOn && heads ? [[slug, { listedOn, readOn: stored.retrievedAt.toISOString().slice(0, 10), heads }] as const] : [];
    }),
  );
}
