import { sql, type SQL } from "drizzle-orm";

import { CORRECTED_NAMES } from "@/lib/jurisdictions/reader-names";
import { jurisdictions } from "./schema";

const literal = (text: string) => `'${text.replaceAll("'", "''")}'`;
/** Written into the statement: a query that also groups or sorts by the name has to repeat the very same expression. */
const corrections = sql.raw(Object.entries(CORRECTED_NAMES).map(([slug, name]) => `WHEN ${literal(slug)} THEN ${literal(name)}`).join(" "));

/**
 * A place's name as readers see it, for a query that prints or sorts by it.
 * The corrections are the ones of `readerName`; every other name is stored.
 */
export const readerNameColumn: SQL<string> = sql<string>`CASE ${jurisdictions.slug} ${corrections} ELSE ${jurisdictions.name} END`;

/** The same in a hand-written statement, for the alias it gives the table. */
export const readerNameOf = (alias: string): SQL<string> => sql<string>`CASE ${sql.raw(alias)}.slug ${corrections} ELSE ${sql.raw(alias)}.name END`;
