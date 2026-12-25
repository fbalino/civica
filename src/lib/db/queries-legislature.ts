import { isEligibleElectionField } from "@/lib/elections/corpus-audit-runtime";
import { getCountryElections } from "@/lib/db/queries-elections";
import { getLegislativeBodies } from "@/lib/db/queries-government-bodies";
import {
  latestLegislativeElection,
  legislativeElectionsAfterAudit,
} from "@/lib/elections/calendar";
import {
  calendarDate,
  splitByElectionDate,
} from "@/lib/elections/date-status";

/**
 * Election context for the Civica Data → Legislature section.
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
  lastElectionYear: string | null;
  /** Display name of that election, e.g. "2025 German federal election". */
  lastElectionName: string | null;
  /**
   * A source-dated election whose date is already behind the render date while
   * its outcome is not in Civica's records (YYYY-MM-DD).
   */
  passedElectionDate: string | null;
  /** Four-digit year of the next legislative election still ahead, if any. */
  nextElectionYear: string | null;
  /** A source date is not necessarily an official schedule; projections are separate. */
  nextElectionBasis: "source_dated" | "term_projection" | null;
  nextElectionStatus: "tentative" | "source_dated" | "held" | "unknown" | null;
  lastElectionResultsStatus: "compiled" | "not_compiled" | null;
}

export interface LegislatureContext {
  keyFacts: LegislatureKeyFacts;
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
  today: string = calendarDate(new Date()),
): Promise<LegislatureContext> {
  const [bodies, elections] = await Promise.all([
    getLegislativeBodies(jurisdictionId),
    getCountryElections(jurisdictionId),
  ]);

  // Electoral system + turnout from the most recent PAST legislative
  //    election. `election_type` casing varies ("legislative" / "Legislative")
  //    so we match case-insensitively. A row belongs to one chamber, named
  //    beside its facts when the country has more than one.
  const past = latestLegislativeElection(elections, bodies);
  const { ahead, passed } = splitByElectionDate(
    legislativeElectionsAfterAudit(elections),
    (row) => ({
      electionDate: row.election.electionDate,
      temporalClass: row.audit.temporalClass,
    }),
    today,
  );
  const next = ahead[0];
  const passedSourceDated = passed.at(-1);
  const nextAudit = next?.audit ?? null;
  const pastAudit = past?.audit ?? null;
  const timingAudit = passedSourceDated?.audit ?? nextAudit ?? pastAudit;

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
        ? (past?.election.electoralSystem ?? null)
        : null,
      turnoutPercent:
        past?.election.turnoutPercent != null
          ? Number(past.election.turnoutPercent)
          : null,
      electionChamber:
        bodies.length > 1
          ? (bodies.find(({ id }) => id === past?.election.bodyId)?.name ?? null)
          : null,
      lastElectionYear: yearOf(past?.election.electionDate),
      lastElectionName: past?.election.electionName ?? null,
      passedElectionDate: passedSourceDated?.election.electionDate ?? null,
      nextElectionYear: yearOf(next?.election.electionDate),
      nextElectionBasis:
        nextAudit?.temporalClass === "source_dated_upcoming"
          ? "source_dated"
          : nextAudit?.temporalClass === "projection_due"
            ? "term_projection"
            : null,
      nextElectionStatus:
        nextAudit?.temporalClass === "projection_due"
          ? "unknown"
          : nextAudit?.sourceEventStatus === "tentative"
            ? "tentative"
            : nextAudit?.sourceEventStatus === "source_dated"
              ? "source_dated"
              : nextAudit?.sourceEventStatus === "held"
                ? "held"
                : nextAudit
                  ? "unknown"
                  : null,
      lastElectionResultsStatus: past
        ? isEligibleElectionField(past.election.id, "results")
          ? "compiled"
          : "not_compiled"
        : null,
    },
    electionEvidence: timingAudit?.evidence.sourceId
      ? {
          sourceId: timingAudit.evidence.sourceId,
          retrievedAt: timingAudit.evidence.retrievedAt,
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
