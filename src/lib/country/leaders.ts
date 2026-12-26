import { isCiaRosterOfficeType as isRosterOffice, publishedTermStartDate } from "@/lib/factbook/cabinet-roster";
import { headKind, type HeadsList } from "@/lib/factbook/listed-heads";
import type { getLeaderTimeline } from "@/lib/db/queries-government";
import { titleCaseTitle } from "@/lib/text/title-case";
import { writtenDate } from "./dates";
import { personInWords, type FactbookPost } from "./factbook-government";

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

/** "Members of the Presidency", "Co-prince of Andorra": what co-holders are called alike. The record gives both co-princes the title of one of them. */
const CO_TITLE = /^(?:\p{L}+ )?(co-\p{L}+\b.*)$/iu;
/** The record gives every member of a presidency the title of its chair, which only one of them has at a time. */
const PRESIDENCY = /^Chair(?:man|woman|person) of the (?=Presidency\b)/i;
export const sharedTitle = (office: string): string => {
  const own = office.match(CO_TITLE)?.[1];
  return own ? own.charAt(0).toUpperCase() + own.slice(1) : office.replace(PRESIDENCY, "Member of the ");
};

/**
 * A stored start as exactly as it is known. The record stores every start as a
 * day, so one known only by its year reads as January 1, and one known by its
 * month as the first: only a source that prints the same day can confirm it.
 */
export function startAsKnown(day: string | null, printed: string | null = null): string | null {
  if (day === null || day.length !== 10 || day === printed || !day.endsWith("-01")) return day;
  if (day.endsWith("-01-01")) return day.slice(0, 4);
  return printed?.startsWith(day.slice(0, 7)) ? day.slice(0, 7) : day;
}

/**
 * Parties that ended years before a leader they are recorded for took office.
 * The record keeps a membership without its end, and nobody holds a post today
 * for a party that is gone. The years are those of the linked Wikidata items,
 * read on 2026-12-25.
 */
const ENDED_PARTIES: Readonly<Record<string, number>> = {
  "Communist Party of the Soviet Union": 1991, // Q79854
  "Zimbabwe African People's Union": 1987, // Q203423
  "Hungarian Democratic Forum": 2011, // Q766275
  "Rally of the Togolese People": 2012, // Q1514253
  "Action Congress of Nigeria": 2013, // Q343617
  "Ak Jol": 2010, // Q413561
};

/** The party recorded for a term, unless it had ended before the term began. */
export const partyInOffice = (party: string | null, since: string | null): string | null =>
  party !== null && since !== null && ENDED_PARTIES[party] < Number(since.slice(0, 4)) ? null : party;

const holderOf = (row: LeaderRow): Holder => ({
  // "Philippe of Belgium", on Belgium's own page.
  person: row.officeType === "head_of_state" || row.officeType === "head_of_government" ? row.personName.replace(/ of (?:the )?\p{Lu}[\p{L}' -]+$/u, "") : row.personName,
  post: postWithoutPlace(officeTitle(row.officeName, row.officeType)),
  // Wikidata files having no party as a party of its own.
  party: row.partyName && /^(?:independent politician|independent|non-?partisan(?:ism)?)$/i.test(row.partyName) ? "independent" : partyInOffice(row.partyName, row.startDate?.toString() ?? null),
  since: publishedTermStartDate(row.officeType, row.startDate)?.toString().slice(0, 10) ?? null,
});

const newestFirst = (a: Holder, b: Holder) => (b.since ?? "").localeCompare(a.since ?? "");

type Post = "head_of_government" | "head_of_state";

/** "Swiss Federal Council" is a body and not a person in office. */
export const isBody = (name: string) => /\b(?:Council|Cabinet|Government|Committee)\b/.test(name);

const inPost = (rows: readonly LeaderRow[], post: Post, isCurrent: boolean): Holder[] =>
  rows
    .filter((row) => row.officeType === post && row.isCurrent === isCurrent && !isBody(row.personName))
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

/** Given names so common that one of them alone, in two names, says nothing. */
const COMMON = /^(?:m[ou]h?amm?[ae]d|ahm[ae]d|ali|hassan|jose|juan|maria|john|jean)$/;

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
  if (a.since?.length !== 10 || b.since?.length !== 10) return !shared.every((word) => COMMON.test(word));
  return Math.abs(Date.parse(a.since) - Date.parse(b.since)) <= 120 * DAY;
}

/** Wikidata, the archived CIA World Factbook, and the CIA's list of world leaders, which it still updates. */
export type LeaderSource = "wikidata" | "cia" | "roster";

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
  /** Everybody who holds the post together, where they took it on different days. `holder` then names them all. */
  each?: readonly Holder[];
  /** Whom the Factbook names among the holders of such a post, and whom the record names in their place. */
  instead?: { named: readonly Holder[]; recorded: readonly Holder[] };
  /** Who chaired a presidency of several members when the Factbook was archived, and for how long a turn lasts. */
  chair?: { person: string; since: string | null; turn: string | null };
  /** On a president: another one a source still has as head of government, from before this one took office. A country has one president, so that record is out of date. */
  outdated?: { holder: Holder; source: LeaderSource };
  /** The CIA's list of world leaders, where it names one of the two people or the only one. */
  list?: Pick<HeadsList, "listedOn" | "readOn">;
  /** The first day Wikidata gives, where the Factbook had somebody else in office since. The page prints no day then. */
  contested?: { since: string; named: Holder };
  /** Another first day the Factbook gives the same person, and whether that is only a later term: a vote for the post lies between the two days. */
  also?: { since: string; isLaterTerm: boolean };
  /** The body Wikidata records in the post, where the Factbook names a person: "Swiss Federal Council". */
  body?: string;
  /** Wikidata's holder, whose name a list of the CIA refutes: it has somebody else in that post after the record's first day. No page prints the name. */
  refuted?: { record: Holder; listed: string; listedOn: string; readOn: string };
}

const inOrder = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** People recorded in one post from the same day hold it together: the two captains of San Marino. */
function together(records: readonly Holder[]): Holder | undefined {
  const [first] = records;
  const with_ = records.filter(({ post, since }) => since !== null && post === first.post && since === first.since);
  return with_.length > 1 ? { ...first, person: inOrder(with_.map(({ person }) => person)), party: null } : first;
}

const CO_POST = /\bco-/i;
/** "French Co-Prince of Andorra" on Andorra's own page: "Co-prince". */
const inWord = (post: string) => {
  const own = sharedTitle(post).replace(/ of .+$/, "");
  return own.charAt(0).toUpperCase() + own.slice(1).toLowerCase();
};

/**
 * A post several people hold, each from a day of their own: Andorra's two
 * co-princes, or the members of a presidency. All of them, and whom the
 * Factbook names in place of one. The record dates a member by the present
 * term, and the Factbook by the day of joining, which is the one in the post.
 */
function coHeld(records: readonly Holder[], factbook: FactbookPost | null): PostToday | null {
  const isPresidency = records.every(({ post }) => PRESIDENCY.test(post));
  if (records.length < 2 || !(isPresidency || records.every(({ post }) => CO_POST.test(post)))) return null;
  const { presidency } = factbook ?? {};
  const people = isPresidency ? presidency?.members : factbook && CO_POST.test(factbook.title) ? [factbook, ...(factbook.together ?? [])] : [];
  const printed = (people ?? []).map(({ person, since }): Holder => ({ person, since, post: factbook!.title, party: null }));
  const each = records
    .map((stored): Holder => {
      const same = printed.find((other) => samePerson(stored, other));
      if (isPresidency) return { ...stored, post: sharedTitle(stored.post), since: same?.since ?? startAsKnown(stored.since) };
      const record = { ...stored, since: startAsKnown(stored.since, same?.since) };
      return { ...record, post: inWord(record.post), since: same?.since && record.since && same.since.startsWith(record.since) ? same.since : record.since };
    })
    .toSorted((a, b) => (a.since ?? "9").localeCompare(b.since ?? "9"));
  const named = printed.filter((other) => !each.some((record) => samePerson(record, other)));
  const recorded = each.filter((record) => !printed.some((other) => samePerson(record, other)));
  const dated = each.some(({ since }) => since !== null && printed.some((other) => other.since === since));
  const chair = isPresidency && presidency ? { ...presidency.chair, turn: presidency.turn, person: each.find((record) => samePerson(record, { ...presidency.chair, since: null }))?.person ?? presidency.chair.person } : null;
  return {
    holder: { person: inOrder(each.map(({ person }) => person)), post: isPresidency ? each[0].post.replace(/^Member /, "Members ") : `${each[0].post}s`, party: null, since: null },
    source: "wikidata",
    datedBy: dated ? "cia" : "wikidata",
    other: null,
    before: null,
    each,
    ...(named.length > 0 ? { instead: { named, recorded } } : null),
    ...(chair ? { chair } : null),
  };
}

/**
 * Wikidata's current holder beside the one in the Factbook's archived edition.
 * No rule says which of the two is right about a person in office, so where
 * they name two people both stand. A record that starts after the edition was
 * archived is newer, and contradicts nothing. Of two that differ, the later
 * start is printed first; of two that start in the same days, the dated
 * edition's. That is an order for reading, not a choice.
 */
export function postToday(rows: readonly LeaderRow[], post: Post, factbook: FactbookPost | null, edition: string, today: string = edition, hasVotedBetween: (from: string, to: string) => boolean = () => false): PostToday | null {
  const current = inPost(rows, post, true);
  const shared = coHeld(current, factbook);
  if (shared) return shared;
  const own = together(current);
  const body = rows.find((row) => row.officeType === post && row.isCurrent && isBody(row.personName))?.personName;
  const printed: Holder | null = factbook && { person: factbook.person, post: factbook.title, party: null, since: factbook.since };
  // The source gives the post a term, and it is over. An older record is of an earlier term still.
  const isSame = own && printed && samePerson(own, printed);
  const record = own && { ...own, since: isSame ? startAsKnown(own.since, printed.since) : startAsKnown(own.since) };
  const over = factbook?.until != null && factbook.until < today;
  if (over && (!record?.since || record.since < factbook.until!)) return null;
  if (!record) return printed && { holder: printed, source: "cia", datedBy: "cia", other: null, before: null, ...(body ? { body } : null) };
  // A governor general who stood in for the crown was never the monarch, and a president filed for a day as premier too was no premier.
  const elsewhere = rows.filter((row) => row.isCurrent && row.officeType !== post).map(holderOf);
  const inThisPost = ({ person, since }: Holder) => !/^Monarch\b/i.test(record.post) && !elsewhere.some((other) => other.person === person && other.since === since);
  const before = inPost(rows, post, false).filter(inThisPost).find(({ person, since, post: title }) => person !== record.person && title === record.post && since !== null && record.since !== null && since < record.since && Number(record.since.slice(0, 4)) - Number(since.slice(0, 4)) <= LONGEST_STAY) ?? null;
  if (printed && !over && !SHARED_POST.test(printed.post) && !samePerson(record, printed) && !(record.since !== null && record.since >= edition)) {
    const [own, edited] = [{ holder: record, source: "wikidata" as const }, { holder: printed, source: "cia" as const }];
    const ownFirst = !sameDays(record.since, printed.since) && (record.since ?? "") > (printed.since ?? "");
    const [first, second] = ownFirst ? [own, edited] : [edited, own];
    return { ...first, datedBy: first.source, other: second, before: null };
  }
  // The Factbook's day stands where the record has none, or gives no more than its year or month.
  const dated = printed?.since && !SHARED_POST.test(printed.post) && (record.since === null || (isSame && record.since.length < printed.since.length && printed.since.startsWith(record.since))) ? printed.since : null;
  const holder = dated ? { ...record, since: dated } : record;
  const also = isSame && !SHARED_POST.test(printed.post) ? anotherDay(holder.since, printed.since, hasVotedBetween) : null;
  return { holder, source: "wikidata", datedBy: dated ? "cia" : "wikidata", other: null, before: before && { ...before, since: startAsKnown(before.since) }, ...(also ? { also } : null) };
}

/** The Factbook's first day of the same person, where it is another than the record's and not the same change of hands. */
function anotherDay(since: string | null, printed: string | null, hasVotedBetween: (from: string, to: string) => boolean): PostToday["also"] | null {
  if (since === null || printed === null || since.startsWith(printed) || printed.startsWith(since) || sameDays(since, printed)) return null;
  return { since: printed, isLaterTerm: since < printed && hasVotedBetween(since, printed) };
}

const ACTING = /\b(?:acting|interim|caretaker|transition(?:al)?) /i;

/** "Hasan SAMPLE Akhund (Acting)" and "Ana SAMPLE, Dr." as people write them. */
const listedName = (name: string) => personInWords(name.replace(/\s*\([^)]*\)/g, "").replace(/,.*$/, "").replace(/\s+/g, " ").trim());

/** The one person a list has in a post, by the kind of post the first readable title is. Null where it has nobody there, or several. */
function onList(list: HeadsList, titles: readonly string[]): Holder | null {
  const kind = titles.map(headKind).find((each) => each !== null);
  const rows = kind ? list.heads.filter(({ title }) => headKind(title) === kind) : [];
  if (rows.length !== 1) return null;
  const [{ title, name }] = rows;
  const [acting] = `${title} ${name}`.match(/\b(?:acting|interim|caretaker|transition(?:al)?)\b/i) ?? [];
  const post = titles.find((each) => headKind(each) === kind)!.replace(ACTING, "");
  return { person: listedName(name), post: acting ? `${acting.charAt(0).toUpperCase()}${acting.slice(1).toLowerCase()} ${post}` : post, party: null, since: null };
}

/**
 * A post without a name on record that a list of the CIA rules out, whatever
 * the age of the list. The list has somebody else in the record's own post on
 * a day by which the record says its holder had taken it. That alone can mean
 * a term with a gap, and then both names stand. It rules the name out where
 * nothing else could be meant: the Factbook's holder of the same post took it
 * in the same days, so one change of hands has two names; or the Factbook
 * gives the post to a president, so nobody but the record speaks for the
 * premier it names.
 */
export function withoutRefuted(post: PostToday | null, list: HeadsList | null): PostToday | null {
  if (!post?.other || !list || post.each) return post;
  const [record, printed] = post.source === "wikidata" ? [post.holder, post.other.holder] : [post.other.holder, post.holder];
  const [kind, printedKind] = [headKind(record.post), headKind(printed.post)];
  const listed = kind && onList(list, [record.post]);
  if (!listed || !printedKind || record.since === null || record.since >= list.listedOn || samePerson(record, listed)) return post;
  if (kind === printedKind && !(sameDays(record.since, printed.since) && samePerson(printed, listed))) return post;
  return { holder: printed, source: "cia", datedBy: "cia", other: null, before: null, refuted: { record, listed: listed.person, listedOn: list.listedOn, readOn: list.readOn } };
}

/**
 * A post read beside the CIA's list of world leaders. A list newer than the
 * archived Factbook is the CIA's later word and stands in the Factbook's
 * place. Where it names somebody else than Wikidata, who by the record took
 * office before the list, both people stand, the one in office on the later
 * day first. That is an order for reading, not a choice. Where it agrees with
 * Wikidata, that person stands alone, but without a first day on which the
 * Factbook, archived later, had somebody else.
 */
export function besideList(post: PostToday | null, factbook: FactbookPost | null, list: HeadsList | null, edition: string): PostToday | null {
  // Whoever holds a post together or for a period is not told by one row of a list.
  if (!list || list.listedOn < edition || post?.each || factbook?.until || SHARED_POST.test(post?.holder.post ?? "")) return post;
  const record = post?.source === "wikidata" ? post.holder : post?.other?.source === "wikidata" ? post.other.holder : null;
  const printed: Holder | null = factbook && { person: factbook.person, post: factbook.title, party: null, since: factbook.since };
  // The Factbook says which post it is. A list with a president and no prime minister says nothing of a prime minister.
  const listed = onList(list, [printed?.post, record?.post].filter((title) => title != null));
  if (!listed || (record?.since && record.since >= list.listedOn)) return post;
  const day = { listedOn: list.listedOn, readOn: list.readOn };
  // The Factbook had the same person in the same post, and with a first day. An acting president since confirmed holds another.
  const isPrinted = printed !== null && samePerson(printed, listed) && ACTING.test(printed.post) === ACTING.test(listed.post);
  const named: Holder = isPrinted ? printed : listed;
  if (!record) return isPrinted ? post : { holder: listed, source: "roster", datedBy: "roster", other: null, before: null, list: day, ...(post?.body ? { body: post.body } : null), ...(post?.refuted ? { refuted: post.refuted } : null) };
  // One source has the president as head of government and the other the prime minister: a list with both in office settles nothing.
  const [printedKind, recordKind] = [printed && headKind(printed.post), headKind(record.post)];
  if (isPrinted && printedKind && recordKind && printedKind !== recordKind) return post;
  if (!samePerson(record, listed)) return { holder: named, source: "roster", datedBy: isPrinted ? "cia" : "roster", other: { holder: record, source: "wikidata" }, before: null, list: day };
  if (!post?.other) return post;
  // Both have the same person now, so the Factbook's name is the one before. Its days can still refute the record's.
  const isRefuted = record.since !== null && (printed!.since === null || record.since <= printed!.since || sameDays(record.since, printed!.since));
  return { holder: isRefuted ? { ...record, since: null } : record, source: "wikidata", datedBy: "wikidata", other: null, before: null, ...(isRefuted ? { contested: { since: record.since!, named: printed! } } : null) };
}

/** Two sources that date one change of hands by the day it happened and the day it was sworn in. */
export const sameDays = (a: string | null, b: string | null) => a !== null && b !== null && (a === b || (a.length === 10 && b.length === 10 && Math.abs(Date.parse(a) - Date.parse(b)) <= 7 * DAY));

/**
 * The later of the two highest posts to change hands. Null when it cannot be
 * told: a post without a date, or one the sources date differently, may have
 * changed after the other. Where they name two people for the same days, the
 * day still stands.
 */
export function lastChange(posts: readonly (PostToday | null)[]): PostToday | null {
  // Of a post several people hold, the last to take it is the one it changed to.
  const known = posts.filter((post) => post !== null).map((post) => (post.each ? { ...post, holder: post.each.toSorted(newestFirst)[0] } : post));
  if (known.length === 0) return null;
  const agreed = known.filter(({ holder, other, instead }) => holder.since !== null && !instead && (other === null || sameDays(holder.since, other.holder.since)));
  const latest = agreed.toSorted((a, b) => b.holder.since!.localeCompare(a.holder.since!) || Number(a.other !== null) - Number(b.other !== null))[0];
  if (!latest) return null;
  const last = latest.holder.since!;
  // A post known to have changed hands only in the same year may have done so after.
  const isVague = (since: string) => since.length < last.length && last.startsWith(since);
  const mayBeLater = ({ holder, other, also }: PostToday) => [holder.since, ...(other ? [other.holder.since] : []), ...(also && !also.isLaterTerm ? [also.since] : [])].some((since) => since === null || isVague(since) || (since > last && !sameDays(since, last)));
  return known.some((post) => post !== latest && mayBeLater(post)) ? null : latest;
}

export interface CabinetPost {
  person: string;
  /** The first two posts, and how many more there are. */
  role: string;
  /** All of them, where there are more. */
  all: string | null;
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
export const rosterName = (name: string) =>
  name
    .replace(/,+\s*(?:(?:Lt|Maj|Brig)\.? )?(?:(?:Dr|Hon|Prof|Eng|Sir|Gen|Col)\.?)?$/, "")
    .replace(/\p{Lu}{3,}/gu, (word) => word.charAt(0) + word.slice(1).toLowerCase())
    .replace(/\b(\p{Lu})\.(\p{Ll})\./gu, (_, a: string, b: string) => `${a}.${b.toUpperCase()}.`)
    .replace(/\bMc(\p{Ll})/gu, (_, letter: string) => `Mc${letter.toUpperCase()}`);

/** The most posts of one person that fit under a name. */
const POSTS_SHOWN = 2;

/** The roster lists some heads of government among their ministers. Their other portfolios stay. */
const HIGHEST = /^(?:President|Prime Minister|Premier|Chancellor|Federal Chancellor|Head of Government)\b/;

/** Two spellings of one whole name. A single word in common is not enough. */
export function sameName(a: string, b: string): boolean {
  const [own, other] = [tokens(a), tokens(b)];
  const [short, long] = own.length <= other.length ? [own, other] : [other, own];
  return a === b || (short.length > 1 && short.every((word) => long.some((each) => alike(word, each))));
}

const PRESIDENT = /^(?:(?:interim|acting|transitional) )?president$/i;

/**
 * The two highest posts read against each other. One person under two
 * spellings is one person. And where a president took office after another who
 * is still on record as head of government, the older record is told as such
 * and names nobody in office. Two days of one week are one inauguration, dated
 * by the day the Factbook prints too: `printed` holds its days.
 */
export function settlePosts(head: PostToday | null, state: PostToday | null, printed: readonly (string | null)[] = []): { head: PostToday | null; state: PostToday | null } {
  if (!head || !state || head.other || state.other || head.each || state.each) return { head, state };
  if (sameName(head.holder.person, state.holder.person)) {
    // The spelling stays the officeholder record's own.
    const person = state.source === "wikidata" ? state.holder.person : head.holder.person;
    const isOneDay = head.holder.since !== state.holder.since && sameDays(head.holder.since, state.holder.since);
    const { holder: { since }, datedBy } = [state, head].find(({ holder }) => printed.includes(holder.since)) ?? state;
    const settled = ({ also, ...post }: PostToday): PostToday => ({ ...post, ...(also && !(isOneDay && also.since === since) ? { also } : null), ...(isOneDay ? { datedBy } : null), holder: { ...post.holder, person, ...(isOneDay ? { since } : null) } });
    return { head: settled(head), state: settled(state) };
  }
  const isOlder = head.holder.since !== null && state.holder.since !== null && head.holder.since < state.holder.since;
  return isOlder && PRESIDENT.test(head.holder.post) && PRESIDENT.test(state.holder.post) ? { head: null, state: { ...state, outdated: { holder: head.holder, source: head.source } } } : { head, state };
}

/** "It was printed before Ana Sample took office on October 21, 2025." Said of a roster older than the head of government, whose ministers may have left with the one before. */
export function rosterBefore(head: PostToday | null, rosterDay: string | null): string | null {
  if (!head || head.other || !rosterDay || head.holder.since === null || head.holder.since <= rosterDay) return null;
  const { person, since } = head.holder;
  return `It was printed before ${person} took office ${since.length === 10 ? "on" : "in"} ${writtenDate(since)}.`;
}

/** The holders of the two highest posts, one by one. */
export const highestOf = (posts: readonly (PostToday | null)[]): Holder[] => posts.flatMap((post) => (post ? [...(post.each ?? [post.holder]), ...(post.other ? [post.other.holder] : [])] : []));

/** One of the two highest posts as a roster prints it: "Head of Govt.", "Pres., Swiss Confederation". A president of a senate or a court is another matter. */
const TOP_TITLE = /^(?:Head of (?:State|Govt|Government)\b|(?:Federal )?President(?:, Swiss Confederation| of the Republic)?$)/;

/**
 * Whether a row of the roster was overtaken by a higher post: a president is
 * no longer the vice president an older roster lists, and whoever took one of
 * the two highest posts after its day has left the ones before. Those two are
 * told from the sources that date them, so a roster never adds a second
 * president.
 */
export function isOvertaken({ personName, officeName, officeType }: Pick<LeaderRow, "personName" | "officeName" | "officeType">, highest: readonly Holder[], rosterDay: string | null): boolean {
  if (officeType === "head_of_state" || officeType === "head_of_government") return false;
  const role = roleInWords(officeName);
  if (highest.length > 0 && isRosterOffice(officeType) && TOP_TITLE.test(role)) return true;
  const now = highest.filter(({ person }) => sameName(person, personName));
  return now.length > 0 && (SENIOR[0].test(role) || (rosterDay !== null && now.some(({ since }) => since !== null && since > rosterDay)));
}

/**
 * Everyone listed in the government now, the senior posts first, without the
 * two highest, whose holders are `highest`, and without posts they have left.
 * Someone with two posts is one person with both.
 */
export function cabinetOf(rows: readonly LeaderRow[], highest: readonly Holder[] = [], rosterDay: string | null = null): CabinetPost[] {
  const people = new Map<string, { person: string; roles: string[]; party: string | null }>();
  for (const row of rows) {
    const { isCurrent, officeType, personName, officeName } = row;
    if (!isCurrent || (officeType !== "deputy_head" && officeType !== "cabinet") || isOvertaken(row, highest, rosterDay)) continue;
    const role = roleInWords(officeName);
    if (HIGHEST.test(role) && highest.some(({ person }) => sameName(person, personName))) continue;
    const known = people.get(personName);
    if (!known) people.set(personName, { person: personName, roles: [role], party: partyInOffice(row.partyName, null) });
    else if (!known.roles.includes(role)) known.roles.push(role);
  }
  return [...people.values()]
    .map(({ person, roles, party }) => ({ person, party, roles: roles.toSorted((a, b) => seniority(a) - seniority(b)) }))
    .toSorted((a, b) => seniority(a.roles[0]) - seniority(b.roles[0]))
    .map(({ person, roles, party }) => ({ person: rosterName(person), role: `${roles.slice(0, POSTS_SHOWN).join("; ")}${roles.length > POSTS_SHOWN ? `; ${roles.length - POSTS_SHOWN} more` : ""}${party ? `, ${party}` : ""}`, all: roles.length > POSTS_SHOWN ? roles.join("; ") : null }));
}
