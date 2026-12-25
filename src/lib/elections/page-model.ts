import type { QualifiedElection } from "@/lib/db/queries-elections";
import { resolvePartyColor } from "@/lib/data/party-colors";
import { upcomingElectionEvents } from "./calendar";
import {
  ELECTION_CORPUS_AUDIT,
  getElectionProjectionDisplayGroupCount,
} from "./corpus-audit-runtime";

/**
 * The /elections page model: exactly the fields the page renders. Countries
 * and provenance repeat on hundreds of rows, so each row names them by index
 * into one table.
 */
export interface ElectionsPageModel {
  countries: ElectionCountry[];
  sources: ElectionSource[];
  upcoming: UpcomingElection[];
  past: PastElection[];
}

export interface ElectionCountry {
  slug: string;
  name: string;
  iso2: string | null;
  continent: string | null;
}

export interface ElectionSource {
  source: string;
  retrievedAt: string | null;
}

interface ElectionItem {
  id: string;
  /** Index into `countries`. */
  country: number;
  type: string | null;
  date: string | null;
  /** Index into `sources`. */
  source: number | null;
}

export interface UpcomingElection extends ElectionItem {
  /** A Civica term-length projection rather than a source date. */
  projected: boolean;
  status: string;
}

export interface ElectionResult {
  label: string;
  color: string;
  votesPercent: number | null;
  seats: number | null;
}

export interface PastElection extends ElectionItem {
  /** Electoral system, with the publisher page that names it. */
  system: { label: string; url: string } | null;
  turnout: { percent: number; source: number | null } | null;
  results: ElectionResult[];
  /** Other chamber contests of the same event. */
  related: Array<{
    id: string;
    name: string | null;
    date: string | null;
    results: ElectionResult[];
  }>;
}

type ElectionInput = Omit<QualifiedElection, "statements">;

function indexTable<T>(keyOf: (value: T) => string) {
  const values: T[] = [];
  const indexes = new Map<string, number>();
  return {
    values,
    index(value: T): number {
      const key = keyOf(value);
      const known = indexes.get(key);
      if (known !== undefined) return known;
      indexes.set(key, values.length);
      return values.push(value) - 1;
    },
  };
}

function resultRows(row: ElectionInput): ElectionResult[] {
  return row.results.map((result, index) => ({
    label: result.candidateName || result.partyName || "Unknown",
    color: resolvePartyColor(
      result.partyColor,
      result.partyName ?? result.candidateName,
      index,
    ),
    votesPercent: result.votesPercent,
    seats: result.seatsWon,
  }));
}

/** Build the page model from qualified elections in date order. */
export function buildElectionsPageModel(
  rows: readonly ElectionInput[],
): ElectionsPageModel {
  const countries = indexTable<ElectionCountry>((country) => country.slug);
  const sources = indexTable<ElectionSource>(
    ({ source, retrievedAt }) => `${source}|${retrievedAt}`,
  );
  const sourceIndex = (
    evidence: { sourceId: string | null; retrievedAt: string | null } | null,
  ) =>
    evidence?.sourceId
      ? sources.index({
          source: evidence.sourceId,
          retrievedAt: evidence.retrievedAt,
        })
      : null;
  const item = (row: ElectionInput): ElectionItem => ({
    id: row.election.id,
    country: countries.index({
      slug: row.jurisdiction.slug,
      name: row.jurisdiction.name,
      iso2: row.jurisdiction.iso2,
      continent: row.jurisdiction.continent,
    }),
    type: row.election.electionType,
    date: row.election.electionDate,
    source: sourceIndex(row.audit.evidence),
  });

  const historical = rows.filter(
    (row) => row.audit.temporalClass === "historical",
  );
  const relatedByEvent = Map.groupBy(
    historical.filter((row) => row.audit.primaryRowId !== row.election.id),
    (row) => row.audit.primaryRowId,
  );

  return {
    upcoming: upcomingElectionEvents(rows).map((row) => ({
      ...item(row),
      projected: row.audit.temporalClass === "projection_due",
      status: row.audit.sourceEventStatus,
    })),
    past: historical
      .filter((row) => row.audit.primaryRowId === row.election.id)
      .map((row) => ({
        ...item(row),
        system:
          row.election.electoralSystem &&
          row.audit.evidence.sourceId === "ipu_parline" &&
          row.eventSourceUrl
            ? { label: row.election.electoralSystem, url: row.eventSourceUrl }
            : null,
        turnout:
          row.election.turnoutPercent == null
            ? null
            : {
                percent: row.election.turnoutPercent,
                source: sourceIndex(row.audit.fieldEvidence.turnout),
              },
        results: resultRows(row),
        related: (relatedByEvent.get(row.election.id) ?? []).map((contest) => ({
          id: contest.election.id,
          name: contest.election.electionName,
          date: contest.election.electionDate,
          results: resultRows(contest),
        })),
      }))
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")),
    countries: countries.values,
    sources: sources.values,
  };
}

export interface ElectionCoverage {
  asOf: string;
  baselineRows: number;
  qualifiedEvents: number;
  quarantinedRows: number;
  sovereignJurisdictions: number;
  legislativeJurisdictions: number;
  presidentialJurisdictions: number;
  sourceDatedUpcoming: number;
  turnoutRows: number;
  projectionGroups: number;
  limitedRecognitionJurisdictions: number;
  ipuRightsReview: "verified" | "pending";
  ideaRightsReview: "verified" | "pending";
}

/** Corpus coverage counts from the checked audit, not the live rows. */
export function electionCoverage(): ElectionCoverage {
  const { asOf, raw, qualified, sourceRights } = ELECTION_CORPUS_AUDIT;
  const rightsReview = (sourceId: string) =>
    sourceRights.find((row) => row.sourceId === sourceId)?.reviewStatus ??
    "pending";
  return {
    asOf,
    baselineRows: raw.rows,
    qualifiedEvents: qualified.conceptualEvents,
    quarantinedRows: qualified.quarantinedRows,
    sovereignJurisdictions: qualified.sovereignJurisdictions,
    legislativeJurisdictions: qualified.legislativeJurisdictions,
    presidentialJurisdictions: qualified.presidentialJurisdictions,
    sourceDatedUpcoming: qualified.sourceDatedUpcomingEvents,
    turnoutRows: qualified.turnoutEligibleRows,
    projectionGroups: getElectionProjectionDisplayGroupCount(),
    limitedRecognitionJurisdictions: qualified.limitedRecognitionJurisdictions,
    ipuRightsReview: rightsReview("ipu_parline"),
    ideaRightsReview: rightsReview("international_idea"),
  };
}

export interface CountryElectionCoverage {
  historicalRecords: number;
  sourceDatedFuture: number;
  hasProjection: boolean;
  compiledResults: number;
}

/**
 * Per-country coverage from the checked audit, keyed by slug. A country with
 * no entry has no election row qualified for display.
 */
export function electionCoverageByCountry(): Record<
  string,
  CountryElectionCoverage
> {
  const coverage: Record<string, CountryElectionCoverage> = {};
  for (const row of ELECTION_CORPUS_AUDIT.rows) {
    const isPublic =
      row.disposition === "qualified_event" ||
      row.disposition === "qualified_contest";
    const isProjection = row.disposition === "projection_only";
    if (!isPublic && !isProjection) continue;
    const entry = (coverage[row.jurisdiction.slug] ??= {
      historicalRecords: 0,
      sourceDatedFuture: 0,
      hasProjection: false,
      compiledResults: 0,
    });
    if (isProjection) entry.hasProjection = true;
    if (!isPublic) continue;
    if (row.temporalClass === "historical") entry.historicalRecords += 1;
    if (row.temporalClass === "source_dated_upcoming") {
      entry.sourceDatedFuture += 1;
    }
    if (row.fieldEligibility.results) entry.compiledResults += 1;
  }
  return coverage;
}
