import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { partyCompositionRuns } from "@/lib/db/schema";
import { isEligibleElectionField } from "@/lib/elections/corpus-audit-runtime";
import { getCountryElections } from "@/lib/db/queries-elections";
import { getLegislatureRecords } from "@/lib/db/queries-government";
import {
  latestLegislativeElection,
  nextLegislativeElection,
} from "@/lib/elections/calendar";
import { fallbackWithoutDatabase } from "@/lib/platform/cached-render";

/**
 * Section-scoped queries for the deepened Civica Data → Legislature section.
 *
 * These read ONLY columns that actually carry data today:
 *
 *   - `legislature_parties.is_ruling_coalition` — set for a small set of
 *     bodies (≈9). Drives the optional government/opposition balance bar.
 *     Absent for most countries → the bar is skipped, never faked.
 *   - `elections.electoral_system` / `turnout_percent` / `election_date` —
 *     present for ~13 countries with an ingested legislative election. Drive
 *     the key-facts strip. Absent → those cells are simply omitted.
 *
 * No fabricated values: every field is nullable and the UI degrades to a
 * clean empty state when the underlying row is missing.
 */

/** Per-body coalition signal, keyed by the government_bodies UUID. */
export interface ChamberCoalition {
  bodyId: string;
  /** Sum of seats held by parties flagged `is_ruling_coalition = true`. */
  coalitionSeats: number;
  /** Number of distinct parties in the governing coalition. */
  coalitionPartyCount: number;
  /**
   * Lowercased set of party names flagged as governing-coalition members,
   * used by the party browser to tag rows Government / Opposition. We key by
   * normalised name because the chamber data the chart already builds doesn't
   * carry the `is_ruling_coalition` flag through.
   */
  coalitionPartyNames: string[];
}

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
  /** Four-digit year of the next scheduled legislative election, if any. */
  nextElectionYear: string | null;
  /** A source date is not necessarily an official schedule; projections are separate. */
  nextElectionBasis: "source_dated" | "term_projection" | null;
  nextElectionStatus: "tentative" | "source_dated" | "held" | "unknown" | null;
  lastElectionResultsStatus: "compiled" | "not_compiled" | null;
}

export interface LegislatureContext {
  keyFacts: LegislatureKeyFacts;
  /** One entry per legislative body that has coalition flags. May be empty. */
  coalitions: ChamberCoalition[];
  /** ISO timestamp of the last IPU Parline sync (drives the SourceDot). */
  partySyncAt: string | null;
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

/**
 * When Civica last retrieved THIS legislature's party seats from IPU Parline:
 * the latest IPU composition run recorded for the given bodies (APR-D179),
 * not the source-wide sync time.
 */
export async function getPartySourceSyncAt(
  bodyIds: readonly string[],
): Promise<string | null> {
  if (bodyIds.length === 0) return null;
  const rows = await db
    .select({
      retrievedAt: sql<Date | null>`max(${partyCompositionRuns.sourceRetrievedAt})`.mapWith(
        partyCompositionRuns.sourceRetrievedAt,
      ),
    })
    .from(partyCompositionRuns)
    .where(
      sql`${partyCompositionRuns.bodyId} IN ${bodyIds}
        AND ${partyCompositionRuns.sourceId} = 'ipu_parline'`,
    );
  const v = rows[0]?.retrievedAt;
  return v ? v.toISOString() : null;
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
  // 1. Coalition flags, scoped to this jurisdiction's legislative bodies.
  const { bodies, parties } = await getLegislatureRecords(jurisdictionId);
  const bodyIds = bodies.map((b) => b.id);

  const byBody = new Map<string, ChamberCoalition>();
  for (const row of parties) {
    if (!row.isRulingCoalition) continue;
    const entry = byBody.get(row.bodyId) ?? {
      bodyId: row.bodyId,
      coalitionSeats: 0,
      coalitionPartyCount: 0,
      coalitionPartyNames: [],
    };
    entry.coalitionSeats += row.seatCount ?? 0;
    entry.coalitionPartyCount += 1;
    entry.coalitionPartyNames.push(row.partyName.toLowerCase().trim());
    byBody.set(row.bodyId, entry);
  }

  // 2. Electoral system + turnout from the most recent PAST legislative
  //    election. `election_type` casing varies ("legislative" / "Legislative")
  //    so we match case-insensitively. A row belongs to one chamber, named
  //    beside its facts when the country has more than one.
  const elections = await getCountryElections(jurisdictionId);
  const past = latestLegislativeElection(elections, bodies);
  const next = nextLegislativeElection(elections);
  const nextAudit = next?.audit ?? null;
  const pastAudit = past?.audit ?? null;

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

  // A failed read throws when a database is configured, so a cached country
  // page never stores a legislature without its sync date (PLT-033).
  const partySyncAt = await getPartySourceSyncAt(bodyIds).catch(
    fallbackWithoutDatabase(() => null),
  );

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
    coalitions: [...byBody.values()],
    partySyncAt,
    electionEvidence: (nextAudit ?? pastAudit)?.evidence.sourceId
      ? {
          sourceId: (nextAudit ?? pastAudit)!.evidence.sourceId!,
          retrievedAt: (nextAudit ?? pastAudit)!.evidence.retrievedAt,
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
