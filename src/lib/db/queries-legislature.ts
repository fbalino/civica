import { and, sql, desc, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { elections, statements } from "@/lib/db/schema";
import {
  ELECTION_CORPUS_AUDIT,
  getElectionAuditRow,
  isAuditedProjection,
  isAuditedPublicElection,
  isEligibleElectionField,
  isPrimaryElectionEvent,
} from "@/lib/elections/corpus-audit-runtime";
import { loadLiveElectionContentFingerprints } from "@/lib/elections/corpus-audit-live";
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
  // Electoral system + turnout from the most recent PAST legislative
  // election. `election_type` casing varies ("legislative" / "Legislative")
  // so we match case-insensitively. `body_id` is unpopulated today, so we
  // scope to the jurisdiction and treat the fact as legislature-level.
  const pastLegislative = await db
    .select({
      id: elections.id,
      electoralSystem: elections.electoralSystem,
      turnoutPercent: elections.turnoutPercent,
      electionDate: elections.electionDate,
      electionName: elections.electionName,
    })
    .from(elections)
    .where(
      sql`${elections.jurisdictionId} = ${jurisdictionId}
        AND ${elections.electionType} ILIKE 'legislativ%'
        AND ${elections.electionDate} <= ${ELECTION_CORPUS_AUDIT.asOf}`,
    )
    .orderBy(desc(elections.electionDate));

  const nextLegislative = await db
    .select({ id: elections.id, electionDate: elections.electionDate })
    .from(elections)
    .where(
      sql`${elections.jurisdictionId} = ${jurisdictionId}
        AND ${elections.electionType} ILIKE 'legislativ%'
        AND ${elections.electionDate} > ${ELECTION_CORPUS_AUDIT.asOf}`,
    )
    .orderBy(asc(elections.electionDate));

  const liveFingerprints = await loadLiveElectionContentFingerprints([
    ...pastLegislative.map((row) => row.id),
    ...nextLegislative.map((row) => row.id),
  ]);

  const past = pastLegislative.find((row) =>
    isAuditedPublicElection(row.id, liveFingerprints.get(row.id)),
  );
  const datedAfterAudit = nextLegislative.filter(
    (row) =>
      isPrimaryElectionEvent(row.id) &&
      (isAuditedPublicElection(row.id, liveFingerprints.get(row.id)) ||
        isAuditedProjection(row.id, liveFingerprints.get(row.id))),
  );
  const { ahead, passed } = splitByElectionDate(
    datedAfterAudit,
    (row) => ({
      electionDate: row.electionDate,
      temporalClass: getElectionAuditRow(row.id)?.temporalClass ?? "unknown",
    }),
    today,
  );
  const next = ahead[0];
  const passedSourceDated = passed.findLast(
    (row) =>
      getElectionAuditRow(row.id)?.temporalClass === "source_dated_upcoming",
  );
  const nextAudit = next ? getElectionAuditRow(next.id) : null;
  const pastAudit = past ? getElectionAuditRow(past.id) : null;
  const timingAudit =
    (passedSourceDated ? getElectionAuditRow(passedSourceDated.id) : null) ??
    nextAudit ??
    pastAudit;

  const systemStatements = past
    ? await db
        .select({
          sourceId: statements.sourceId,
          retrievedAt: statements.retrievedAt,
          objectValue: statements.objectValue,
        })
        .from(statements)
        .where(
          and(
            eq(statements.subjectTable, "elections"),
            eq(statements.subjectId, past.id),
            eq(statements.predicate, "ipu_last_election"),
            eq(statements.sourceId, "ipu_parline"),
          ),
        )
        .limit(1)
    : [];
  const systemStatement = systemStatements.find((statement) => {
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
      electoralSystem: systemStatement ? (past?.electoralSystem ?? null) : null,
      turnoutPercent:
        past?.turnoutPercent != null &&
        isEligibleElectionField(past.id, "turnout")
          ? Number(past.turnoutPercent)
          : null,
      lastElectionYear: yearOf(past?.electionDate),
      lastElectionName: past?.electionName ?? null,
      passedElectionDate: passedSourceDated?.electionDate ?? null,
      nextElectionYear: yearOf(next?.electionDate),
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
        ? isEligibleElectionField(past.id, "results")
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
