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

/** A title that names an office. The record also holds one that is something else altogether. */
const NAMES_AN_OFFICE = /presiden|minister|premier|chancellor|head of|leader|taoiseach|king|queen|monarch|sultan|emir|emperor|pope|prince|captain|chair|governor|ao o le malo/i;
const POST_TITLES: Readonly<Record<string, string>> = { head_of_state: "Head of state", head_of_government: "Head of government" };
/**
 * The title of a post as every page prints it. Cyprus's president is stored
 * under a title that names no office: one of the two highest posts then goes
 * by what it is. The record keeps its own words.
 */
export const officeTitle = (office: string, type: string): string => (POST_TITLES[type] && !NAMES_AN_OFFICE.test(office) ? POST_TITLES[type] : office);

const holderOf = (row: LeaderRow): Holder => ({
  // "Philippe of Belgium", on Belgium's own page.
  person: row.officeType === "head_of_state" || row.officeType === "head_of_government" ? row.personName.replace(/ of (?:the )?\p{Lu}[\p{L}' -]+$/u, "") : row.personName,
  post: postWithoutPlace(officeTitle(row.officeName, row.officeType)),
  // Wikidata files having no party as a party of its own.
  party: row.partyName && /^(?:independent politician|independent|non-?partisan(?:ism)?)$/i.test(row.partyName) ? "independent" : row.partyName,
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

const inOrder = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** People recorded in one post from the same day hold it together: the three members of a presidency. */
function together(records: readonly Holder[]): Holder | undefined {
  const [first] = records;
  const with_ = records.filter(({ post, since }) => since !== null && post === first.post && since === first.since);
  return with_.length > 1 ? { ...first, person: inOrder(with_.map(({ person }) => person)), post: first.post.replace(/^Chair(?:man|person) of the /, "Members of the "), party: null } : first;
}

/**
 * Wikidata's current holder beside the one in the Factbook's archived edition.
 * No rule says which of the two is right about a person in office, so where
 * they name two people both stand. A record that starts after the edition was
 * archived is newer, and contradicts nothing. Of two that differ, the later
 * start is printed first; of two that start in the same days, the dated
 * edition's. That is an order for reading, not a choice.
 */
export function postToday(rows: readonly LeaderRow[], post: Post, factbook: FactbookPost | null, edition: string, today: string = edition): PostToday | null {
  const record = together(inPost(rows, post, true));
  const printed: Holder | null = factbook && { person: factbook.person, post: factbook.title, party: null, since: factbook.since };
  // The source gives the post a term, and it is over. An older record is of an earlier term still.
  const over = factbook?.until != null && factbook.until < today;
  if (over && (!record?.since || record.since < factbook.until!)) return null;
  if (!record) return printed && { holder: printed, source: "cia", datedBy: "cia", other: null, before: null };
  const before = inPost(rows, post, false).find(({ person, since, post: title }) => person !== record.person && title === record.post && since !== null && record.since !== null && since < record.since && Number(record.since.slice(0, 4)) - Number(since.slice(0, 4)) <= LONGEST_STAY) ?? null;
  if (printed && !over && !SHARED_POST.test(printed.post) && !samePerson(record, printed) && !(record.since !== null && record.since >= edition)) {
    const [own, edited] = [{ holder: record, source: "wikidata" as const }, { holder: printed, source: "cia" as const }];
    const ownFirst = !sameDays(record.since, printed.since) && (record.since ?? "") > (printed.since ?? "");
    const [first, second] = ownFirst ? [own, edited] : [edited, own];
    return { ...first, datedBy: first.source, other: second, before: null };
  }
  const dated = record.since === null && printed?.since && !SHARED_POST.test(printed.post) ? printed.since : null;
  return { holder: dated ? { ...record, since: dated } : record, source: "wikidata", datedBy: dated ? "cia" : "wikidata", other: null, before };
}

/** Two sources that date one change of hands by the day it happened and the day it was sworn in. */
const sameDays = (a: string | null, b: string | null) => a !== null && b !== null && (a === b || (a.length === 10 && b.length === 10 && Math.abs(Date.parse(a) - Date.parse(b)) <= 7 * DAY));

/**
 * The later of the two highest posts to change hands. Null when it cannot be
 * told: a post without a date, or one the sources date differently, may have
 * changed after the other. Where they name two people for the same days, the
 * day still stands.
 */
export function lastChange(posts: readonly (PostToday | null)[]): PostToday | null {
  const known = posts.filter((post) => post !== null);
  if (known.length === 0) return null;
  const agreed = known.filter(({ holder, other }) => holder.since !== null && (other === null || sameDays(holder.since, other.holder.since)));
  const latest = agreed.toSorted((a, b) => b.holder.since!.localeCompare(a.holder.since!) || Number(a.other !== null) - Number(b.other !== null))[0];
  if (!latest) return null;
  const mayBeLater = ({ holder, other }: PostToday) => [holder.since, ...(other ? [other.holder.since] : [])].some((since) => since === null || (since > latest.holder.since! && !sameDays(since, latest.holder.since)));
  return known.some((post) => post !== latest && mayBeLater(post)) ? null : latest;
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

/** The posts a reader looks for first, in the order governments list them. Any other keeps the roster's own order after these. */
const SENIOR: readonly RegExp[] = [
  /^(?:(?:First|Executive|Senior|Second|Acting) )*(?:Deputy|Vice)[- ](?:President|Prime Minister|Premier|Chancellor|Chairman|Chair|Head)|^(?:Tanaiste|Tánaiste)/i,
  /foreign(?! trade)|external (?:affairs|relations)|international relations|Secretary of State$|Department of State/i,
  /financ(?!ial services)|treasury|exchequer|^(?:national )?econom(?:y\b|ic affairs)/i,
  /interior|home (?:affairs|department|secretary)|homeland/i,
  /(?<!civil )defen[cs]e|armies/i,
  /justice|attorney general/i,
];
const seniority = (role: string) => {
  const at = SENIOR.findIndex((post) => post.test(role));
  // A minister of state for a senior subject is not its minister.
  return at < 0 || /^(?:Minister of State|Minister Delegate|Deputy Minister|Junior|Permanent Representative|Ambassador|Governor|Chief of Staff|Secretary of State (?:for|to|at|in))\b/i.test(role) && at > 0 && !/^Secretary of State for (?:Foreign|Defen[cs]e|Justice|the Home|Home|the Treasury|Economic)/i.test(role) ? SENIOR.length : at;
};

/** "Wycliffe Sample, Dr." and "Muhammad al-SAMPLE", as the roster prints them. Initials stay capital. */
const rosterName = (name: string) =>
  name
    .replace(/,+\s*(?:(?:Lt|Maj|Brig)\.? )?(?:(?:Dr|Hon|Prof|Eng|Sir|Gen|Col)\.?)?$/, "")
    .replace(/\p{Lu}{3,}/gu, (word) => word.charAt(0) + word.slice(1).toLowerCase())
    .replace(/\b(\p{Lu})\.(\p{Ll})\./gu, (_, a: string, b: string) => `${a}.${b.toUpperCase()}.`)
    .replace(/\bMc(\p{Ll})/gu, (_, letter: string) => `Mc${letter.toUpperCase()}`);

/** The most posts of one person that fit under a name. */
const POSTS_SHOWN = 2;

/** The roster lists some heads of government among their ministers. Their other portfolios stay. */
const HIGHEST = /^(?:President|Prime Minister|Premier|Chancellor|Federal Chancellor|Head of Government)\b/;

/**
 * Everyone listed in the government now, the senior posts first, without the
 * two highest, whose holders are `highest`. Someone with two posts is one
 * person with both.
 */
export function cabinetOf(rows: readonly LeaderRow[], highest: readonly string[] = []): CabinetPost[] {
  const people = new Map<string, { person: string; roles: string[] }>();
  for (const { isCurrent, officeType, personName, officeName } of rows) {
    if (!isCurrent || (officeType !== "deputy_head" && officeType !== "cabinet")) continue;
    const role = roleInWords(officeName);
    if (HIGHEST.test(role) && highest.includes(personName)) continue;
    const known = people.get(personName);
    if (!known) people.set(personName, { person: personName, roles: [role] });
    else if (!known.roles.includes(role)) known.roles.push(role);
  }
  return [...people.values()]
    .map(({ person, roles }) => ({ person, roles: roles.toSorted((a, b) => seniority(a) - seniority(b)) }))
    .toSorted((a, b) => seniority(a.roles[0]) - seniority(b.roles[0]))
    .map(({ person, roles }) => ({ person: rosterName(person), role: `${roles.slice(0, POSTS_SHOWN).join("; ")}${roles.length > POSTS_SHOWN ? `; ${roles.length - POSTS_SHOWN} more` : ""}` }));
}
