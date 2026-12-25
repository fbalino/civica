import type { QualifiedElection } from "@/lib/db/queries-elections";
import {
  ELECTION_CORPUS_AUDIT,
  getElectionPublicFutureKey,
  isPrimaryElectionEvent,
} from "./corpus-audit-runtime";

/**
 * The public calendar: one row per future source-dated event or term-length
 * projection, in date order.
 */
export function upcomingElectionEvents<
  Row extends Pick<QualifiedElection, "election" | "audit">,
>(rows: readonly Row[]): Row[] {
  const seenPublicEvents = new Set<string>();
  return rows.filter(({ election, audit }) => {
    if (
      !isPrimaryElectionEvent(election.id) ||
      (audit.temporalClass !== "source_dated_upcoming" &&
        audit.temporalClass !== "projection_due")
    ) {
      return false;
    }
    const publicKey = getElectionPublicFutureKey(election.id);
    if (!publicKey || seenPublicEvents.has(publicKey)) return false;
    seenPublicEvents.add(publicKey);
    return true;
  });
}

/**
 * A country's most recent past legislative election and its next future one
 * (a source date or a term-length projection), from date-ordered rows.
 */
export function legislativeElectionTiming(
  rows: readonly QualifiedElection[],
): { latest: QualifiedElection | null; next: QualifiedElection | null } {
  const { asOf } = ELECTION_CORPUS_AUDIT;
  const legislative = rows.filter(
    (row) =>
      row.election.electionDate !== null &&
      row.election.electionType?.toLowerCase().startsWith("legislativ"),
  );
  const held = legislative.filter(
    (row) =>
      row.election.electionDate! <= asOf &&
      row.audit.disposition !== "projection_only",
  );
  // Two chambers elected on one day are separate rows; the audit's primary
  // row speaks for the event.
  const latestDate = held.at(-1)?.election.electionDate;
  const latest = held.filter((row) => row.election.electionDate === latestDate);
  return {
    latest:
      latest.find((row) => isPrimaryElectionEvent(row.election.id)) ??
      latest[0] ??
      null,
    next:
      legislative.find(
        (row) =>
          row.election.electionDate! > asOf &&
          isPrimaryElectionEvent(row.election.id),
      ) ?? null,
  };
}
