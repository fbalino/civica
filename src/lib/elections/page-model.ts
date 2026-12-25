import type { QualifiedElection } from "@/lib/db/queries-elections";
import { sourcedPartyColor } from "@/lib/data/party-colors";
import { upcomingElectionEvents } from "./calendar";
import { hasElectionDatePassed, splitByElectionDate } from "./date-status";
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
  /** Dates still ahead of the day the page was rendered. */
  upcoming: UpcomingElection[];
  /** Source dates that have gone by without a recorded result. */
  datePassed: UpcomingElection[];
  /** Term-length estimates left out because their year has ended. */
  lapsedEstimates: number;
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

/** One party's seats. The stored percentages are shares of these seats, never of votes, so they stay out. */
export interface ElectionResult {
  label: string;
  /** Only a colour a source gives the party. */
  color?: string;
  seats: number;
}

interface ChamberContest {
  id: string;
  /** The chamber elected, where the record names it: "National Assembly". */
  chamber?: string;
  results?: ElectionResult[];
}

/** What a vote has no record of is left out, so that hundreds of rows do not each send a list of nulls. */
export interface PastElection extends ElectionItem, ChamberContest {
  /** Electoral system, with the publisher page that names it. */
  system?: { label: string; url: string };
  turnout?: { percent: number; source: number | null };
  /** Other chambers elected in the same event. */
  related?: ChamberContest[];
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

/** Seats by party, largest first. A row without seats says nothing a reader can use. */
function resultRows(row: ElectionInput): ElectionResult[] | undefined {
  const rows = row.results
    .flatMap((result) => {
      const partyName = result.partyName ?? result.candidateName;
      if (result.seatsWon === null) return [];
      return {
        label: result.candidateName || result.partyName || "Unknown",
        color:
          sourcedPartyColor({
            recordedColor: result.partyColor,
            partyName,
            countryIso2: row.jurisdiction.iso2,
          }) ?? undefined,
        seats: result.seatsWon,
      };
    })
    .sort((a, b) => b.seats - a.seats);
  return rows.length > 0 ? rows : undefined;
}

/** "2026 National Assembly election" names a chamber; "Presidential election" does not. */
function chamberOf({ election }: ElectionInput): string | undefined {
  if (election.electionType !== "legislative") return undefined;
  return /^\d{4}\s+(.+) election$/.exec(election.electionName ?? "")?.[1];
}

/**
 * Build the page model from qualified elections in date order. The audit labels
 * dates relative to its own day; readers need them relative to `today`
 * (YYYY-MM-DD), and the nightly rebuild keeps that split current.
 */
export function buildElectionsPageModel(
  rows: readonly ElectionInput[],
  today: string,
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

  const future = splitByElectionDate(
    upcomingElectionEvents(rows),
    (row) => ({
      electionDate: row.election.electionDate,
      temporalClass: row.audit.temporalClass,
    }),
    today,
  );
  const dated = (row: ElectionInput): UpcomingElection => ({
    ...item(row),
    projected: row.audit.temporalClass === "projection_due",
    status: row.audit.sourceEventStatus,
  });

  return {
    upcoming: future.ahead.map(dated),
    datePassed: future.passed.map(dated),
    lapsedEstimates: future.lapsedEstimates.length,
    past: historical
      .filter((row) => row.audit.primaryRowId === row.election.id)
      .map((row) => ({
        ...item(row),
        chamber: chamberOf(row),
        system:
          row.election.electoralSystem &&
          row.audit.evidence.sourceId === "ipu_parline" &&
          row.eventSourceUrl
            ? { label: row.election.electoralSystem, url: row.eventSourceUrl }
            : undefined,
        turnout:
          row.election.turnoutPercent == null
            ? undefined
            : {
                percent: row.election.turnoutPercent,
                source: sourceIndex(row.audit.fieldEvidence.turnout),
              },
        results: resultRows(row),
        related: relatedByEvent.get(row.election.id)?.map((contest) => ({
          id: contest.election.id,
          chamber: chamberOf(contest),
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
  /** Source dates behind `today` with no recorded result. */
  datePassed: number;
  hasProjection: boolean;
  compiledResults: number;
}

/**
 * Per-country coverage from the checked audit, keyed by slug. A country with
 * no entry has no election row qualified for display.
 */
export function electionCoverageByCountry(
  today: string,
): Record<string, CountryElectionCoverage> {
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
      datePassed: 0,
      hasProjection: false,
      compiledResults: 0,
    });
    const hasPassed = hasElectionDatePassed(row, today);
    if (isProjection && !hasPassed) entry.hasProjection = true;
    if (!isPublic) continue;
    if (row.temporalClass === "historical") entry.historicalRecords += 1;
    if (row.temporalClass === "source_dated_upcoming") {
      if (hasPassed) entry.datePassed += 1;
      else entry.sourceDatedFuture += 1;
    }
    if (row.fieldEligibility.results) entry.compiledResults += 1;
  }
  return coverage;
}
