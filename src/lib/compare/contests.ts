import type { QualifiedElection } from "@/lib/db/queries-elections";

/** What a vote was for. Votes stand beside each other only when they filled the same kind of office. */
export type ContestKind = "presidency" | "lower" | "upper" | "other";

export const CONTESTS: readonly { kind: ContestKind; label: string }[] = [
  { kind: "presidency", label: "President" },
  { kind: "lower", label: "Lower or single chamber" },
  { kind: "upper", label: "Upper chamber" },
  { kind: "other", label: "Other elections" },
];

/** A chamber as stored, to tell which one a legislative vote filled. */
export interface StoredChamber {
  id: string;
  chamberType: string | null;
}

/**
 * Read from the stored type of the vote and the chamber it filled, never from
 * its name. A vote for a chamber that is not on record is an "other" vote.
 */
export function contestOf({ election: { electionType, bodyId } }: Pick<QualifiedElection, "election">, chambers: readonly StoredChamber[]): ContestKind {
  const type = electionType?.toLowerCase() ?? "";
  if (type.startsWith("president")) return "presidency";
  const chamber = type.startsWith("legislativ") ? chambers.find(({ id }) => id === bodyId) : undefined;
  if (!chamber) return "other";
  return chamber.chamberType?.toLowerCase() === "upper" ? "upper" : "lower";
}

export interface LatestVotes<Row> {
  /** The latest vote for each kind of office whose result the election record holds. */
  latest: Partial<Record<ContestKind, Row>>;
  /** The latest vote of all, where the record holds its day and no result. */
  open: Partial<Record<ContestKind, Row>>;
}

/** The latest votes for each kind of office, from rows in date order. */
export function latestContests<Row extends Pick<QualifiedElection, "election" | "audit" | "results">>(rows: readonly Row[], chambers: readonly StoredChamber[]): LatestVotes<Row> {
  const [latest, open]: Partial<Record<ContestKind, Row>>[] = [{}, {}];
  for (const row of rows) {
    if (row.audit.temporalClass !== "historical") continue;
    const kind = contestOf(row, chambers);
    if (row.results.length > 0) {
      latest[kind] = row;
      delete open[kind];
    } else open[kind] = row;
  }
  return { latest, open };
}
