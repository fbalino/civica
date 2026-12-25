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
  /** Term-length estimates that have gone by: the term is over and no newer vote is on record. */
  termOver: UpcomingElection[];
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

/** One chamber's seats. Two chambers elected on one day differ in their system as well as their result. */
export interface ChamberContest {
  id: string;
  /** The chamber elected, where the record names it: "National Assembly". */
  chamber?: string;
  /** Electoral system, with the publisher page that names it. */
  system?: { label: string; url: string };
  results?: ElectionResult[];
}

/** What a vote has no record of is left out, so that hundreds of rows do not each send a list of nulls. */
export interface PastElection extends ElectionItem {
  turnout?: { percent: number; source: number | null };
  /** The chambers a legislative vote filled, the lower or only one first. None for a president. */
  contests?: ChamberContest[];
  /** The turnout stored for this upper chamber is that of the general election, so it is left out. */
  turnoutElsewhere?: true;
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

/** Upper or lower, from the code IPU Parline gives the chamber: "BS-UC01". A single chamber counts as lower there. */
const chamberCode = ({ audit }: ElectionInput) => /-(LC|UC)\d+/.exec(audit.jurisdictionIdentity?.sourceRecordId ?? "")?.[1];
/** The chamber's own id, which a past contest and the estimate of the next one share. */
const bodyOf = ({ audit }: ElectionInput) => audit.chamberContestKey?.split("|").at(-1);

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

  // International IDEA counts the voters of a general election. The importer
  // gives that figure to every legislative row within 45 days of it, so an
  // upper chamber that is appointed, or chosen later by other bodies, carries
  // the turnout of a vote it took no part in.
  const lowerVotes = new Set(
    historical.filter((row) => chamberCode(row) === "LC").map((row) => `${row.jurisdiction.slug} ${row.election.electionDate}`),
  );
  const isOwnDay = (row: ElectionInput) =>
    chamberCode(row) === "UC" && !lowerVotes.has(`${row.jurisdiction.slug} ${row.election.electionDate}`);

  // One estimate stands for a country. It is the lower or only chamber's
  // wherever there is one: an upper chamber often has a term of its own, and
  // is not what readers mean by the next election. Two chambers due on one day
  // are one estimate already, under whichever row the audit made primary.
  const upperBodies = new Set(historical.filter((row) => chamberCode(row) === "UC").map(bodyOf));
  const isProjection = (row: ElectionInput) => row.audit.temporalClass === "projection_due";
  const isUpper = (row: ElectionInput) => upperBodies.has(bodyOf(row));
  const lowerEstimates = new Set(rows.filter((row) => isProjection(row) && !isUpper(row) && row.audit.primaryRowId === row.election.id).map((row) => row.jurisdiction.slug));

  const future = splitByElectionDate(
    upcomingElectionEvents(rows.filter((row) => !(isProjection(row) && isUpper(row) && lowerEstimates.has(row.jurisdiction.slug)))),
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

  const contest = (row: ElectionInput): ChamberContest => ({
    id: row.election.id,
    chamber: chamberOf(row),
    system:
      row.election.electoralSystem && row.audit.evidence.sourceId === "ipu_parline" && row.eventSourceUrl
        ? { label: row.election.electoralSystem, url: row.eventSourceUrl }
        : undefined,
    results: resultRows(row),
  });
  // Only the year of an estimate is ever printed. Once the counted day is
  // behind, "due in 2026" would point at a date that has gone by.
  const isOver = (row: ElectionInput) => isProjection(row) && row.election.electionDate !== null && row.election.electionDate < today;

  return {
    upcoming: future.ahead.filter((row) => !isOver(row)).map(dated),
    datePassed: future.passed.map(dated),
    termOver: [...future.lapsedEstimates, ...future.ahead.filter(isOver)].map(dated),
    past: historical
      .filter((row) => row.audit.primaryRowId === row.election.id)
      .map((row) => ({
        ...item(row),
        turnout:
          row.election.turnoutPercent == null || isOwnDay(row)
            ? undefined
            : {
                percent: row.election.turnoutPercent,
                source: sourceIndex(row.audit.fieldEvidence.turnout),
              },
        turnoutElsewhere: (row.election.turnoutPercent != null && isOwnDay(row)) || undefined,
        contests:
          row.election.electionType === "legislative"
            ? [row, ...(relatedByEvent.get(row.election.id) ?? [])]
                .sort((a, b) => Number(isUpper(a)) - Number(isUpper(b)))
                .map(contest)
            : undefined,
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
