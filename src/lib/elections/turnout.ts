import type { QualifiedElection } from "@/lib/db/queries-elections";

type Row = Pick<QualifiedElection, "election" | "audit">;

/** Upper or lower, from the code IPU Parline gives the chamber: "BS-UC01". A single chamber counts as lower there. */
export const chamberCode = ({ audit }: Pick<Row, "audit">) => /-(LC|UC)\d+/.exec(audit.jurisdictionIdentity?.sourceRecordId ?? "")?.[1];

/** Why a vote inside a parliament or a college has no turnout. */
export const NOT_POPULAR = "Voters did not cast this vote themselves.";

/**
 * The rows whose stored turnout belongs to another vote. International IDEA
 * counts the voters of a general election. The importer gives that figure to
 * every legislative row within 45 days of it, so an upper chamber that is
 * appointed, or chosen later by other bodies, carries the turnout of a vote it
 * took no part in. It keeps the figure only where the lower chamber was
 * elected on the same day. Every page leaves the others out.
 */
export function borrowedTurnouts(rows: readonly Row[]): ReadonlySet<string> {
  const dayOf = ({ election, audit }: Row) => `${audit.jurisdiction?.slug} ${election.electionDate}`;
  const held = rows.filter(({ audit }) => audit.temporalClass === "historical");
  const lower = new Set(held.filter((row) => chamberCode(row) === "LC").map(dayOf));
  return new Set(held.filter((row) => chamberCode(row) === "UC" && row.election.turnoutPercent != null && !lower.has(dayOf(row))).map(({ election }) => election.id));
}
