import type { QualifiedElection } from "@/lib/db/queries-elections";
import {
  ELECTION_CORPUS_AUDIT,
  isPrimaryElectionEvent,
} from "./corpus-audit-runtime";

function isLegislative({ election }: Pick<QualifiedElection, "election">) {
  return (
    election.electionDate !== null &&
    Boolean(election.electionType?.toLowerCase().startsWith("legislativ"))
  );
}

/**
 * A country's most recent past legislative election, from date-ordered rows.
 * Two chambers elected on one day are separate rows whose voting systems can
 * differ: the lower house speaks for the country, then the audit's primary
 * row. Callers name the chamber beside anything they show from the row.
 */
export function latestLegislativeElection<
  Row extends Pick<QualifiedElection, "election" | "audit">,
>(
  rows: readonly Row[],
  chambers: readonly { id: string; chamberType: string | null }[],
): Row | null {
  const held = rows.filter(
    (row) =>
      isLegislative(row) &&
      row.election.electionDate! <= ELECTION_CORPUS_AUDIT.asOf &&
      row.audit.disposition !== "projection_only",
  );
  const latestDate = held.at(-1)?.election.electionDate;
  const latest = held.filter((row) => row.election.electionDate === latestDate);
  const lowerHouse = chambers.find(({ chamberType }) => chamberType === "lower");
  return (
    latest.find((row) => lowerHouse && row.election.bodyId === lowerHouse.id) ??
    latest.find((row) => isPrimaryElectionEvent(row.election.id)) ??
    latest[0] ??
    null
  );
}
