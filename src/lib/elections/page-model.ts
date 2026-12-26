import type { ElectionOutlook } from "@/lib/db/queries-election-outlook";
import type { QualifiedElection } from "@/lib/db/queries-elections";
import { sourcedPartyColor } from "@/lib/data/party-colors";
import { isPopular, isRenewal, isUnconfirmed, monthOnly, remarkOn, unsettledInWords, votesInWords, votingDays, UNELECTED, whenInWords, type CountryElections, type ElectionLine } from "@/lib/country/elections";
import { hasElectionDatePassed } from "./date-status";
import { otherSystemAtVote, systemOfVote, type StoredSystem } from "./system-names";
import { borrowedTurnouts, chamberCode } from "./turnout";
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
  /** Every voting day still ahead, the earliest first. */
  upcoming: UpcomingElection[];
  /** Days a source gave that have gone by without a recorded result. */
  datePassed: UpcomingElection[];
  /** Term-length estimates that have gone by: the term is over and no newer vote is on record. */
  termOver: UpcomingElection[];
  /** What the Factbook leaves open in a country, in sentences: a vote it expected and nobody recorded, or words without a date. */
  unsettled: { country: number; text: string }[];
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
  /** Index into `sources`. */
  source: number | null;
}

/** What a country votes on in one day, by the rule every page shares (`electionOutlook`). */
export interface UpcomingElection extends ElectionItem {
  /** "Presidential and Senate elections". */
  votes: string;
  /** No more exact than the record: "2027-08-10", "2027-08" or "2027". */
  date: string;
  /** The date in words, with "by" or "Est." where it belongs. */
  when: string;
  /** Who says so, and how firmly. */
  remark: string;
  branch: "executive" | "legislative";
  /** A Civica estimate from the length of a term rather than a source date. */
  projected?: true;
  /** Another source's date for the same vote. */
  also?: string;
  /** Which of the votes share only the month with the date, in words. */
  partly?: string;
  /** The word before the date is part of it: "by January 2028" is no date in January. */
  loose?: true;
  /** Expected this month by an edition that is months old. */
  unconfirmed?: true;
  /** Not a state's own vote. */
  territory?: true;
}

/** One party's seats. The stored percentages are shares of these seats, never of votes, so they stay out. */
export interface ElectionResult {
  label: string;
  /** Only a color a source gives the party. */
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
  /** The record holds no result of this vote, and the country's page draws the seats of the chamber it filled. */
  seated?: true;
  /** Its members were appointed on that date, and nobody voted. */
  appointed?: true;
  /** Of an appointed body: some members hold their seat in another way, and none is elected. */
  unelected?: true;
}

/** What a vote has no record of is left out, so that hundreds of rows do not each send a list of nulls. */
export interface PastElection extends ElectionItem {
  type: string | null;
  date: string | null;
  turnout?: { percent: number; source: number | null };
  /** The chambers a legislative vote filled, the lower or only one first. None for a president. */
  contests?: ChamberContest[];
  /** The turnout stored for this upper chamber is that of the general election, so it is left out. */
  turnoutElsewhere?: true;
  /** A date on which every body named was appointed. It stands in the list and is no vote. */
  appointed?: true;
  unelected?: true;
  /** A parliament or a college chose, and not the voters: every body named was filled that way. */
  indirect?: true;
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

/** The chamber's own id, which its contests share. */
const bodyOf = ({ audit }: ElectionInput) => audit.chamberContestKey?.split("|").at(-1);

/**
 * Build the page model: the past from qualified elections in date order, and
 * what is behind and ahead without a result from `getElectionOutlooks`, read
 * for `today` (YYYY-MM-DD). The nightly rebuild keeps that split current.
 */
export function buildElectionsPageModel(
  rows: readonly ElectionInput[],
  { outlooks, today, seated = new Set(), systems = new Map() }: { outlooks: readonly ElectionOutlook[]; today: string; /** Ids of the chambers whose seats by party a publisher gives. */ seated?: ReadonlySet<string>; /** How each chamber is elected, by its id. */ systems?: ReadonlyMap<string, StoredSystem> },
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
  const item = (row: ElectionInput): ElectionItem & Pick<PastElection, "type" | "date"> => ({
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

  const borrowed = borrowedTurnouts(rows);

  const upperBodies = new Set(historical.filter((row) => chamberCode(row) === "UC").map(bodyOf));
  const isUpper = (row: ElectionInput) => upperBodies.has(bodyOf(row));

  const day = ({ slug, name, iso2, continent, isState }: ElectionOutlook["place"], lines: readonly ElectionLine[]): UpcomingElection => {
    const [first] = lines;
    return {
      id: `${slug} ${first.state} ${first.date}`,
      country: countries.index({ slug, name, iso2, continent }),
      source: sourceIndex({ sourceId: first.source, retrievedAt: first.retrievedAt }),
      votes: votesInWords(lines),
      date: first.date,
      when: whenInWords(first),
      remark: remarkOn(first) ?? "",
      branch: lines.some(({ office }) => office === "executive") ? "executive" : "legislative",
      ...(first.state === "estimate" ? { projected: true } : null),
      ...(first.also ? { also: first.also.date } : null),
      ...(monthOnly(lines) ? { partly: monthOnly(lines)! } : null),
      ...(first.about ? { loose: true } : null),
      ...(isUnconfirmed(first, today) ? { unconfirmed: true } : null),
      ...(isState ? null : { territory: true }),
    };
  };
  const everywhere = (pick: (outlook: CountryElections) => readonly (readonly ElectionLine[])[]) =>
    outlooks
      .flatMap((outlook) => pick(outlook).map((lines) => day(outlook.place, lines)))
      // A month comes after the days of that month: it may be any of them. So does a year.
      .sort((a, b) => a.date.padEnd(10, "~").localeCompare(b.date.padEnd(10, "~")) || countries.values[a.country].name.localeCompare(countries.values[b.country].name, "en"));

  /** The latest vote for each chamber, whose seats are the ones of today. */
  const newest = new Map(historical.toSorted((a, b) => (a.election.electionDate ?? "").localeCompare(b.election.electionDate ?? "")).map((row) => [row.election.bodyId, row.election.id]));
  const idsOf = (is: (line: ElectionLine) => boolean) => new Set(outlooks.flatMap(({ held }) => held.filter(is).map(({ id }) => id)));
  const systemThen = new Map(outlooks.flatMap(({ held }) => held.flatMap(({ id, system }) => (system ? [[id, system] as const] : []))));
  const appointed = idsOf(isRenewal);
  const unelected = idsOf(({ how }) => how === UNELECTED);
  const indirect = idsOf((line) => !isRenewal(line) && !isPopular(line));
  /** The rows of one day, the one that stands for them first. */
  const together = (row: ElectionInput) => [row, ...(relatedByEvent.get(row.election.id) ?? [])];
  const contest = (row: ElectionInput): ChamberContest => {
    const label = systemOfVote(row.election.electoralSystem, systems.get(row.election.bodyId ?? ""));
    // A rule newer than the vote did not fill these seats, nor did any rule for voters fill those of an appointed body.
    const system = appointed.has(row.election.id) || otherSystemAtVote(label, systemThen.get(row.election.id)) ? null : label;
    return {
      id: row.election.id,
      appointed: appointed.has(row.election.id) || undefined,
      unelected: unelected.has(row.election.id) || undefined,
      seated: (row.election.bodyId && row.results.every(({ seatsWon }) => seatsWon === null) && seated.has(row.election.bodyId) && newest.get(row.election.bodyId) === row.election.id) || undefined,
      chamber: chamberOf(row),
      system:
        system && row.audit.evidence.sourceId === "ipu_parline" && row.eventSourceUrl
          ? { label: system, url: row.eventSourceUrl }
          : undefined,
      results: resultRows(row),
    };
  };
  return {
    upcoming: everywhere(({ ahead }) => votingDays(ahead)),
    datePassed: everywhere(({ passed }) => votingDays(passed)),
    termOver: everywhere(({ termOver }) => termOver.map((line) => [line])),
    unsettled: outlooks.flatMap(({ place: { slug, name, iso2, continent }, ...outlook }) => {
      const text = unsettledInWords(outlook);
      return text ? [{ country: countries.index({ slug, name, iso2, continent }), text }] : [];
    }),
    past: historical
      .filter((row) => row.audit.primaryRowId === row.election.id)
      .map((row) => ({
        ...item(row),
        appointed: together(row).every(({ election }) => appointed.has(election.id)) || undefined,
        unelected: together(row).some(({ election }) => unelected.has(election.id)) || undefined,
        indirect: together(row).every(({ election }) => indirect.has(election.id)) || undefined,
        turnout:
          row.election.turnoutPercent == null || borrowed.has(row.election.id)
            ? undefined
            : {
                percent: row.election.turnoutPercent,
                source: sourceIndex(row.audit.fieldEvidence.turnout),
              },
        turnoutElsewhere: borrowed.has(row.election.id) || undefined,
        contests:
          row.election.electionType === "legislative"
            ? together(row)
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

/** Sorted slugs that have at least one qualified election row with compiled results. */
export function countriesWithCompiledResults(): string[] {
  const slugs = new Set<string>();
  for (const row of ELECTION_CORPUS_AUDIT.rows) {
    const isPublic =
      row.disposition === "qualified_event" ||
      row.disposition === "qualified_contest";
    if (isPublic && row.fieldEligibility.results) {
      slugs.add(row.jurisdiction.slug);
    }
  }
  return [...slugs].sort();
}
