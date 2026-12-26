import { isBody, officeTitle, sharedTitle, startAsKnown } from "@/lib/country/leaders";
import type { PostStart } from "@/lib/country/top-posts";
import { postPlace, TOP_POSTS } from "@/lib/country/post-order";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";

const CIA_FACTBOOK_URL = "https://www.cia.gov/the-world-factbook/";

export const PRINCIPAL_LEADER_OFFICE_TYPES = TOP_POSTS;

export type PrincipalLeaderOfficeType =
  (typeof PRINCIPAL_LEADER_OFFICE_TYPES)[number];

export type LeadershipCapacity =
  | "acting"
  | "interim"
  | "caretaker"
  | "source_not_specified";

/** A stored, source-backed name form surfaced on the directory (EXP-029). */
export interface LeaderNameForm {
  value: string;
  languageTag: string;
  /** English language display name, computed once at the server boundary so
   *  the rendered label never depends on the viewer's ICU data. */
  languageLabel: string;
  nameRole: string;
}

export interface LeaderDirectoryInput {
  termId: string;
  personId: string;
  personName: string;
  personWikidataQid: string | null;
  officeId: string;
  officeName: string;
  officeType: PrincipalLeaderOfficeType;
  startDate: string | null;
  jurisdictionId: string;
  jurisdictionName: string;
  jurisdictionSlug: string;
  jurisdictionWikidataQid: string | null;
  jurisdictionStatus: string;
  continent: string | null;
  sourceId: "wikidata";
  sourceUrl: string;
  sourceLicense: string;
  sourceRetrievedAt: string;
  sourceLastSyncAt: string | null;
  /** Stored current person forms (e.g. Wikidata P1559 name in native
   * language). Absent forms stay absent; nothing is inferred from the
   * English display name. */
  personNameForms?: LeaderNameForm[];
  /** Stored current office forms for offices with a publisher identity. */
  officeNameForms?: LeaderNameForm[];
}

export interface LeaderDirectoryRow extends LeaderDirectoryInput {
  leadershipCapacity: LeadershipCapacity;
  coLeadership: boolean;
  dualOffice: boolean;
}

/** One of the two principal offices, as one person holds it. */
export interface LeaderEntryOffice {
  type: PrincipalLeaderOfficeType;
  name: string;
  nameForms?: EntryNameForm[];
  startDate?: string;
  /** The day is the CIA World Factbook's: Wikidata has none, or only its year or month. */
  byFactbook?: true;
  /** Only where the source's own title says acting, interim, or caretaker. */
  capacity?: Exclude<LeadershipCapacity, "source_not_specified">;
  /** The CIA names somebody else in this office. */
  disputed?: true;
}

/** A name in the publisher's own language, where it differs from the one shown. */
export type EntryNameForm = Pick<LeaderNameForm, "value" | "languageTag" | "languageLabel">;

const otherForms = (shown: string, forms: readonly LeaderNameForm[] = []): EntryNameForm[] | undefined => {
  const other = [...new Map(forms.filter(({ value }) => value !== shown).map(({ value, languageTag, languageLabel }) => [`${languageTag} ${value}`, { value, languageTag, languageLabel }])).values()];
  return other.length > 0 ? other : undefined;
};

/**
 * One person leading one country: what a line of /leaders shows, searches, and
 * sorts by. Somebody who is both head of state and head of government has two
 * terms and is one entry.
 */
export interface LeaderEntry
  extends Pick<
    LeaderDirectoryRow,
    "personId" | "personName" | "jurisdictionName" | "jurisdictionSlug" | "continent" | "sourceUrl" | "sourceRetrievedAt"
  > {
  key: string;
  /** The CIA World Factbook where the record's own name is refuted. */
  sourceId: "wikidata" | "cia_factbook";
  personNameForms?: EntryNameForm[];
  coLeadership?: true;
  /** Head of state first. */
  offices: LeaderEntryOffice[];
  /** The earliest recorded start in either office. */
  since?: string;
  /** Whom the CIA names for an office of this person instead, or why a first day is missing, in a sentence each. */
  otherwise?: string[];
}

const byRecordAlone = ({ startDate }: LeaderDirectoryRow): PostStart => ({ since: startAsKnown(startDate?.slice(0, 10) ?? null), byFactbook: false });

/**
 * `startOf` dates a term by the rule of the country's own page, and
 * `isDisputed` says whether another source has somebody else in its office.
 * Without the Factbook a first of January is only a year.
 */
export function leaderDirectoryEntries(rows: readonly (LeaderDirectoryRow & { byCia?: true })[], startOf: (row: LeaderDirectoryRow) => PostStart = byRecordAlone, isDisputed: (row: LeaderDirectoryRow) => boolean = () => false): LeaderEntry[] {
  const entry = (terms: (typeof rows)[number][]): LeaderEntry => {
    const row = terms.find(({ byCia }) => !byCia) ?? terms[0];
    const offices = terms
      .map((term) => ({ term, start: startOf(term) }))
      .map(({ term, start }) => ({
        type: term.officeType,
        name: term.coLeadership ? sharedTitle(officeTitle(term.officeName, term.officeType)) : officeTitle(term.officeName, term.officeType),
        nameForms: term.byCia ? undefined : otherForms(term.officeName, term.officeNameForms),
        startDate: start.since ?? undefined,
        byFactbook: start.byFactbook || undefined,
        capacity: term.leadershipCapacity === "source_not_specified" ? undefined : term.leadershipCapacity,
        disputed: isDisputed(term) || undefined,
      }))
      .sort((a, b) => PRINCIPAL_LEADER_OFFICE_TYPES.indexOf(a.type) - PRINCIPAL_LEADER_OFFICE_TYPES.indexOf(b.type));
    return {
      key: `${row.jurisdictionSlug} ${row.personId.slice(0, 8)}`,
      personId: row.personId,
      personName: row.personName,
      personNameForms: row.byCia ? undefined : otherForms(row.personName, row.personNameForms),
      jurisdictionName: row.jurisdictionName,
      jurisdictionSlug: row.jurisdictionSlug,
      continent: row.continent,
      ...(row.byCia
        ? { sourceId: "cia_factbook" as const, sourceUrl: CIA_FACTBOOK_URL, sourceRetrievedAt: CIA_FACTBOOK_RETRIEVED_AT }
        : { sourceId: row.sourceId, sourceUrl: row.sourceUrl, sourceRetrievedAt: row.sourceRetrievedAt }),
      coLeadership: terms.some((term) => term.coLeadership) || undefined,
      offices,
      since: offices.flatMap(({ startDate }) => startDate ?? []).sort()[0],
    };
  };
  // Countries stay as they came. Within one, the head of state is listed first, whatever order the records came in.
  return [...Map.groupBy(rows, ({ jurisdictionId }) => jurisdictionId).values()].flatMap((country) =>
    [...Map.groupBy(country, ({ personId }) => personId).values()]
      .map(entry)
      .sort((a, b) => postPlace(a.offices[0].type) - postPlace(b.offices[0].type) || a.personName.localeCompare(b.personName)));
}

/** One person once, however many countries they lead: Charles III is one leader of fifteen. A council on record is no person. */
export interface Leader {
  id: string;
  name: string;
  /** The country, two joined by "and", or how many. */
  place: string;
  /** The earliest recorded start in any of them. */
  since?: string;
}

/** Only the offices no other source gives to somebody else count: of the rest nobody can say how long. */
export function leadersOnce(entries: readonly Pick<LeaderEntry, "personId" | "personName" | "jurisdictionName" | "offices">[]): Leader[] {
  const settled = entries
    .filter(({ personName }) => !isBody(personName))
    .map((entry) => ({ ...entry, offices: entry.offices.filter(({ disputed }) => !disputed) }))
    .filter(({ offices }) => offices.length > 0);
  return [...Map.groupBy(settled, ({ personId }) => personId)].map(([id, own]) => ({
    id: id.slice(0, 8),
    name: own[0].personName,
    place: own.length > 2 ? `${own.length} countries` : own.map(({ jurisdictionName }) => jurisdictionName).join(" and "),
    since: own.flatMap(({ offices }) => offices.flatMap(({ startDate }) => startDate ?? [])).sort()[0],
  }));
}

/** The latest year in which at least half of the dated starts still lie: "207 of 325 took office in 2022 or later". */
export function recentHalf(starts: readonly string[]): { year: number; count: number } | null {
  if (starts.length === 0) return null;
  const middle = [...starts].sort().reverse()[Math.ceil(starts.length / 2) - 1];
  const year = Number(middle.slice(0, 4));
  return { year, count: starts.filter((start) => Number(start.slice(0, 4)) >= year).length };
}

export function leadershipCapacityFromSourceLabel(
  officeName: string,
): LeadershipCapacity {
  const normalized = officeName.normalize("NFKC").toLocaleLowerCase("en");
  if (/\bacting\b/.test(normalized)) return "acting";
  if (/\binterim\b/.test(normalized)) return "interim";
  if (/\bcaretaker\b/.test(normalized)) return "caretaker";
  return "source_not_specified";
}

/** Adds only evidence-supported ambiguity/capacity flags; it never infers a
 * conventional permanent office from the absence of an acting label. */
export function annotateLeaderDirectory(
  inputs: LeaderDirectoryInput[],
): LeaderDirectoryRow[] {
  const officeHolders = new Map<string, Set<string>>();
  const personOffices = new Map<string, Set<PrincipalLeaderOfficeType>>();
  for (const row of inputs) {
    const officeKey = `${row.jurisdictionId}\u001f${row.officeType}`;
    const personKey = `${row.jurisdictionId}\u001f${row.personId}`;
    const holders = officeHolders.get(officeKey) ?? new Set<string>();
    holders.add(row.personId);
    officeHolders.set(officeKey, holders);
    const heldTypes =
      personOffices.get(personKey) ?? new Set<PrincipalLeaderOfficeType>();
    heldTypes.add(row.officeType);
    personOffices.set(personKey, heldTypes);
  }
  return inputs.map((row) => ({
    ...row,
    leadershipCapacity: leadershipCapacityFromSourceLabel(row.officeName),
    coLeadership:
      (officeHolders.get(
        `${row.jurisdictionId}\u001f${row.officeType}`,
      )?.size ?? 0) > 1,
    dualOffice:
      (personOffices.get(
        `${row.jurisdictionId}\u001f${row.personId}`,
      )?.size ?? 0) > 1,
  }));
}

export function leaderDirectoryCountSummary(rows: LeaderDirectoryRow[]) {
  return {
    rows: rows.length,
    people: new Set(rows.map((row) => row.personId)).size,
    jurisdictions: new Set(rows.map((row) => row.jurisdictionId)).size,
    ambiguousCapacity: rows.filter(
      (row) => row.leadershipCapacity !== "source_not_specified",
    ).length,
    coLeadershipRows: rows.filter((row) => row.coLeadership).length,
    dualOfficeRows: rows.filter((row) => row.dualOffice).length,
  };
}
