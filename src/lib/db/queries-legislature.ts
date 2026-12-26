import { isEligibleElectionField } from "@/lib/elections/corpus-audit-runtime";
import { getCountryElections } from "@/lib/db/queries-elections";
import { getLegislativeBodies } from "@/lib/db/queries-government-bodies";
import { getElectionOutlook } from "@/lib/db/queries-election-outlook";
import { nextElections, unsettledInWords, type ElectionLine } from "@/lib/country/elections";
import { latestLegislativeElection } from "@/lib/elections/calendar";
import { systemOfVote } from "@/lib/elections/system-names";
import { borrowedTurnouts } from "@/lib/elections/turnout";

/**
 * Election context for the Legislature section of a country's first page.
 *
 * Reads only columns that carry data today: `elections.electoral_system`,
 * `turnout_percent`, and `election_date`, present for the countries with an
 * ingested legislative election. Absent → the UI omits those cells. Party
 * seats and governing parties come from `getLegislatureForJurisdiction`.
 */

/** Country-level "how the legislature is elected" facts. */
export interface LegislatureKeyFacts {
  /** e.g. "Mixed-member proportional", "First-past-the-post". */
  electoralSystem: string | null;
  /** Voter turnout of the most recent legislative election, 0–100. */
  turnoutPercent: number | null;
  /** The chamber those two facts describe, when the country has several. */
  electionChamber: string | null;
  /** Four-digit year of the most recent past legislative election. */
  lastElectionId: string | null;
  lastElectionYear: string | null;
  /** Display name of that election, e.g. "2025 German federal election". */
  lastElectionName: string | null;
  /** Votes for the legislature whose date is behind, with no result on record. */
  passedElections: readonly ElectionLine[];
  /** The next vote for the legislature, by the rule every page follows. A source date is not an official schedule. */
  nextElections: readonly ElectionLine[];
  /** What the Factbook leaves open about them, in sentences. Empty where nothing is. */
  unsettled: string;
  lastElectionResultsStatus: "compiled" | "not_compiled" | null;
}

export interface LegislatureContext {
  keyFacts: LegislatureKeyFacts;
  /** Who dates the last election. */
  electionEvidence: {
    sourceId: string;
    retrievedAt: string | null;
  } | null;
  turnoutEvidence: {
    sourceId: string;
    retrievedAt: string | null;
  } | null;
  systemEvidence: {
    sourceId: string;
    retrievedAt: string | null;
  } | null;
}

function yearOf(value: unknown): string | null {
  if (!value) return null;
  const d = new Date(value as string);
  if (Number.isNaN(d.getTime())) return null;
  return String(d.getUTCFullYear());
}

/**
 * Loads the supplementary legislature context for one jurisdiction.
 *
 * Returns a well-formed object in which every field can be null / empty,
 * which the UI renders as an absent cell rather than a placeholder. A failed
 * database read throws when a database is configured (PLT-033).
 */
export async function getLegislatureContext(
  jurisdictionId: string,
): Promise<LegislatureContext> {
  const [bodies, elections, outlook] = await Promise.all([
    getLegislativeBodies(jurisdictionId),
    getCountryElections(jurisdictionId),
    getElectionOutlook(jurisdictionId),
  ]);

  // Electoral system + turnout from the most recent PAST legislative
  //    election. `election_type` casing varies ("legislative" / "Legislative")
  //    so we match case-insensitively. A row belongs to one chamber, named
  //    beside its facts when the country has more than one.
  const past = latestLegislativeElection(elections, bodies);
  const ofLegislature = ({ office }: ElectionLine) => office !== "executive";
  const pastAudit = past?.audit ?? null;
  const chamber = bodies.find(({ id }) => id === past?.election.bodyId);

  const systemStatement = past?.statements.find((statement) => {
    if (
      statement.predicate !== "ipu_last_election" ||
      statement.sourceId !== "ipu_parline"
    ) {
      return false;
    }
    try {
      const value = JSON.parse(statement.objectValue ?? "{}") as {
        electoral_system?: unknown;
      };
      return (
        typeof value.electoral_system === "string" &&
        value.electoral_system.trim().length > 0
      );
    } catch {
      return false;
    }
  });

  return {
    keyFacts: {
      electoralSystem: systemStatement
        ? systemOfVote(past?.election.electoralSystem ?? null, chamber && { family: chamber.electoralSystemFamily, subsystem: chamber.electoralSubsystem })
        : null,
      turnoutPercent:
        past?.election.turnoutPercent != null && !borrowedTurnouts(elections).has(past.election.id)
          ? Number(past.election.turnoutPercent)
          : null,
      electionChamber:
        bodies.length > 1
          ? (chamber?.name ?? null)
          : null,
      lastElectionId: past?.election.id ?? null,
      lastElectionYear: yearOf(past?.election.electionDate),
      lastElectionName: past?.election.electionName ?? null,
      passedElections: outlook.passed.filter(ofLegislature),
      nextElections: nextElections(outlook.ahead.filter(ofLegislature)),
      unsettled: unsettledInWords({ lapsed: outlook.lapsed.filter(ofLegislature), quoted: outlook.quoted.filter(({ office }) => office !== "executive") }),
      lastElectionResultsStatus: past
        ? isEligibleElectionField(past.election.id, "results")
          ? "compiled"
          : "not_compiled"
        : null,
    },
    electionEvidence: pastAudit?.evidence.sourceId
      ? {
          sourceId: pastAudit.evidence.sourceId,
          retrievedAt: pastAudit.evidence.retrievedAt,
        }
      : null,
    turnoutEvidence: pastAudit?.fieldEvidence.turnout
      ? {
          sourceId: pastAudit.fieldEvidence.turnout.sourceId,
          retrievedAt: pastAudit.fieldEvidence.turnout.retrievedAt,
        }
      : null,
    systemEvidence: systemStatement
      ? {
          sourceId: systemStatement.sourceId,
          retrievedAt: systemStatement.retrievedAt
            ? new Date(systemStatement.retrievedAt).toISOString()
            : null,
        }
      : null,
  };
}
