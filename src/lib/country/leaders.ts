import { publishedTermStartDate } from "@/lib/factbook/cabinet-roster";
import type { getLeaderTimeline } from "@/lib/db/queries-government";
import { titleCaseTitle } from "@/lib/text/title-case";
import type { FactbookPost } from "./factbook-government";

export type LeaderRow = Pick<
  Awaited<ReturnType<typeof getLeaderTimeline>>[number],
  "personName" | "officeName" | "officeType" | "partyName" | "startDate" | "endDate" | "isCurrent"
>;

/** One person in one of the two highest posts, as recorded. */
export interface Holder {
  person: string;
  /** "Prime Minister", without the country's name. */
  post: string;
  party: string | null;
  /** The day the record gives, or null. Never the day a roster was read. */
  since: string | null;
}

const PLACE = /^((?:[\p{L}-]+ ){0,3}(?:President|Minister|Chancellor|Premier|Monarch|King|Queen|Emperor|Sultan|Emir|Amir|Prince|Duke|Pope|Governor|Leader)) of (?!the (?:Council|Pontifical|Governorate|Transitional|State Council|Presidential|Government)\b).+$/iu;

/** "monarch of Tuvalu" on Tuvalu's own page: "Monarch". */
export const postWithoutPlace = (office: string) => titleCaseTitle(office.replace(PLACE, "$1"));

const holderOf = (row: LeaderRow): Holder => ({
  // "Philippe of Belgium", on Belgium's own page.
  person: row.officeType === "head_of_state" || row.officeType === "head_of_government" ? row.personName.replace(/ of (?:the )?\p{Lu}[\p{L}' -]+$/u, "") : row.personName,
  post: postWithoutPlace(row.officeName),
  party: row.partyName,
  since: publishedTermStartDate(row.officeType, row.startDate)?.toString().slice(0, 10) ?? null,
});

const newestFirst = (a: Holder, b: Holder) => (b.since ?? "").localeCompare(a.since ?? "");

type Post = "head_of_government" | "head_of_state";

const inPost = (rows: readonly LeaderRow[], post: Post, isCurrent: boolean): Holder[] =>
  rows
    // "Swiss Federal Council" is a body and not a person in office.
    .filter((row) => row.officeType === post && row.isCurrent === isCurrent && !/\b(?:Council|Cabinet|Government|Committee)\b/.test(row.personName))
    .map(holderOf).sort(newestFirst);

const GENERIC = new Set(["the", "and", "bin", "ibn", "van", "von", "der", "den", "del", "dos", "iii", "president", "prime", "minister", "premier", "chancellor", "king", "queen", "prince", "crown", "monarch", "pope", "emir", "amir", "sultan", "sir", "general", "acting", "interim"]);
const tokens = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    // "Abd al-Fattah", "Abdel Fattah" and "Abdelfattah" are one name.
    .replace(/\babd(?:[- ]?[aeu]l)?[- ]+(?:al[- ])?(?=[a-z])/g, "abd")
    .replace(/\babd[aeu]l(?=[a-z])/g, "abd")
    .split(/[^a-z]+/)
    .filter((word) => word.length >= 3 && !GENERIC.has(word));

/** Whether two spellings are close enough to be one name: "Lukashenko" and "Lukashenka". */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
  const previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let corner = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j];
      previous[j] = Math.min(above + 1, previous[j - 1] + 1, corner + (a[i - 1] === b[j - 1] ? 0 : 1));
      corner = above;
    }
  }
  return previous[b.length] <= Math.floor(Math.max(a.length, b.length) / 4);
}

const DAY = 86_400_000;
/** An older record is not the one before: others are missing between the two. In years. */
const LONGEST_STAY = 12;

const REGNAL = / [IVX]+$/;
/** Posts several people hold together: each source names whichever it likes. */
const SHARED_POST = /^(?:co-|captains|chairperson of the presidency)/i;

/** Whether two sources mean the same person. When it cannot be told, they are taken to, and nothing is claimed. */
export function samePerson(a: Pick<Holder, "person" | "since">, b: Pick<Holder, "person" | "since">): boolean {
  const [own, other] = [tokens(a.person), tokens(b.person)];
  if (own.length === 0 || other.length === 0) return true;
  // A father's name inside a name is another person's: only the first name can tell the two apart.
  if (/\b(?:bin|ibn)\b/i.test(a.person) && /\b(?:bin|ibn)\b/i.test(b.person)) return alike(own[0], other[0]);
  const shared = own.filter((word) => other.some((each) => alike(word, each)));
  // A regnal name and a personal one have nothing in common, and may be one person's.
  if (shared.length === 0) return REGNAL.test(a.person) !== REGNAL.test(b.person);
  if (shared.length === own.length || shared.length >= other.length) return true;
  if (a.since?.length !== 10 || b.since?.length !== 10) return true;
  return Math.abs(Date.parse(a.since) - Date.parse(b.since)) <= 120 * DAY;
}

export type LeaderSource = "wikidata" | "cia";

/** Who holds a post, and who else is said to. */
export interface PostToday {
  holder: Holder;
  source: LeaderSource;
  /** Where the first day comes from: the Factbook dates some records that Wikidata leaves undated. */
  datedBy: LeaderSource;
  /** Another person, named by the other source for the same time. Neither is chosen: the page shows both. */
  other: { holder: Holder; source: LeaderSource } | null;
  /** The last person recorded in the post before, only where the record has one. */
  before: Holder | null;
}

/**
 * Wikidata's current holder beside the one in the Factbook's archived edition.
 * No rule says which of the two is right about a person in office, so where
 * they name two people both stand. A record that starts after the edition was
 * archived is newer, and contradicts nothing.
 */
export function postToday(rows: readonly LeaderRow[], post: Post, factbook: FactbookPost | null, edition: string): PostToday | null {
  const [record] = inPost(rows, post, true);
  const printed: Holder | null = factbook && { person: factbook.person, post: factbook.title, party: null, since: factbook.since };
  if (!record) return printed && { holder: printed, source: "cia", datedBy: "cia", other: null, before: null };
  const before = inPost(rows, post, false).find(({ person, since, post: title }) => person !== record.person && title === record.post && since !== null && record.since !== null && since < record.since && Number(record.since.slice(0, 4)) - Number(since.slice(0, 4)) <= LONGEST_STAY) ?? null;
  if (printed && !SHARED_POST.test(printed.post) && !samePerson(record, printed) && !(record.since !== null && record.since >= edition)) {
    return { holder: record, source: "wikidata", datedBy: "wikidata", other: { holder: printed, source: "cia" }, before: null };
  }
  const dated = record.since === null && printed?.since && !SHARED_POST.test(printed.post) ? printed.since : null;
  return { holder: dated ? { ...record, since: dated } : record, source: "wikidata", datedBy: dated ? "cia" : "wikidata", other: null, before };
}

/**
 * The later of the two highest posts to change hands. Null unless every post
 * on record has one holder and a date: with one missing, the later cannot be told.
 */
export function lastChange(posts: readonly (PostToday | null)[]): PostToday | null {
  const known = posts.filter((post) => post !== null);
  if (known.length === 0 || known.some(({ holder, other }) => other !== null || holder.since === null)) return null;
  return known.reduce((latest, post) => (post.holder.since! > latest.holder.since! ? post : latest));
}

export interface CabinetPost {
  person: string;
  role: string;
}

const SHORT: readonly (readonly [RegExp, string])[] = [
  [/\bVice Pres\.(?=\W|$)/g, "Vice President"],
  [/\bPres\.(?=\W|$)/g, "President"],
  [/\bMin\. (?=of\b|for\b|without\b)/gi, "Minister "],
  [/\bMin\.(?=\W|$)/g, "Minister"],
  [/\bSec\.(?=\W|$)/g, "Secretary"],
  [/\bGen\.(?=\W|$)/g, "General"],
  [/\bDep\.(?=\W|$)/g, "Deputy"],
  [/\bFed\.(?=\W|$)/g, "Federal"],
  [/\bGov\.(?=\W|$)/g, "Governor"],
  [/\bGovt\.(?=\W|$)/g, "Government"],
  [/\bDir\.(?=\W|$)/g, "Director"],
  [/\bAsst\.(?=\W|$)/g, "Assistant"],
  [/\bChmn\.(?=\W|$)/g, "Chair"],
  [/\bCtte\.(?=\W|$)/g, "Committee"],
  [/\bIntl\.(?=\W|$)/g, "International"],
  [/\bAdmin\.(?=\W|$)/g, "Administration"],
  [/\bDept\.(?=\W|$)/g, "Department"],
  [/\b(Minister)[- ]Del\.(?=\W|$)/g, "$1 Delegate"],
  [/,?\s*&\s*(?=\p{L}{2})/gu, " and "],
];

/** A roster's post in full words. A ministry goes by its subject: "Min. of Interior" is "Interior". */
export function roleInWords(office: string): string {
  const full = SHORT.reduce((text, [pattern, words]) => text.replace(pattern, words), office).trim();
  const subject = full.match(/^Minister (?:of|for) (?:the )?(.+)$/)?.[1];
  return subject && !/\bMinister\b/.test(subject) ? subject.charAt(0).toUpperCase() + subject.slice(1) : full;
}

/** Everyone the roster lists in the government now, in its order, without the two highest posts. */
export const cabinetOf = (rows: readonly LeaderRow[]): CabinetPost[] =>
  rows.filter(({ isCurrent, officeType }) => isCurrent && (officeType === "deputy_head" || officeType === "cabinet")).map(({ personName, officeName }) => ({ person: personName, role: roleInWords(officeName) }));
