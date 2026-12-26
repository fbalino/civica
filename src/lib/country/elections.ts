import { joinWords } from "@/lib/charts/words";
import { lowerFirst } from "@/lib/text/case";
import { insideSentence } from "@/lib/text/votes";
import { splitByElectionDate } from "@/lib/elections/date-status";
import { borrowedTurnouts } from "@/lib/elections/turnout";
import type { QualifiedElection } from "@/lib/db/queries-elections";
import { datedWords } from "./dates";
import { chambersOf, isUnelected, postOf, presidentsSince, type FactbookChamber } from "./factbook-government";
import { factbookQuotes, factbookVotes, THROUGH_ELECTORS, howPresidentIsChosen, monthsIn, partialDate, presidentsOtherDay, termToCount, wasCountedInShares, type FactbookVote, type Office, type QuotedVote } from "./factbook-elections";
import { isVoteInBody } from "@/lib/elections/votes-in-bodies";

type Row = Pick<QualifiedElection, "election" | "audit"> & Partial<Pick<QualifiedElection, "eventSourceUrl">>;

export interface ElectionLine {
  id: string;
  name: string;
  /** As exact as it is known: "2029-10-28", "2027-04" or "2028". For an estimate only the year. */
  date: string;
  /** The word before the date that belongs to it: "by" or "spring". */
  about: string | null;
  turnout: number | null;
  /** The id of the source that dates it. For an estimate, of the election it was worked out from. */
  source: string | null;
  /**
   * `expected` is the Factbook's word for a vote to come, `lapsed` one it
   * expected before its edition was archived and nobody has written of since,
   * and `estimate` Civica's sum from the length of a term.
   */
  state: "held" | "dated" | "expected" | "passed" | "lapsed" | "estimate";
  /** Null where the record does not say which: a vote for the parliament, or a general election. */
  office: Office | null;
  /** How the body is filled when voters do not elect it themselves: "indirect". */
  how: string | null;
  /** The electoral system the Factbook gives for this very vote. */
  system?: string;
  /** Another source's date for the same vote. */
  also: { date: string; about: string | null } | null;
  /** The Factbook's date for the same vote, whether or not it differs. */
  factbook: { date: string; about: string | null } | null;
  /** The day the source was read. For the Factbook, of the edition Civica keeps. */
  retrievedAt: string | null;
  /** The source calls its own date tentative. */
  tentative: boolean;
  /** The source's record of the event. */
  url: string | null;
}

/** "2024 Uruguayan presidential election" beside its date: "Presidential election". */
export function electionName({ electionName: name, electionType }: Row["election"], place: string): string {
  const own = (name ?? "").replace(/\((?:estimated)\)/i, "").replace(/^Next /, "").replace(/\b(?:19|20)\d\d\b/g, "").replace(/\s+/g, " ").trim();
  if (/\bpresidential elections?\b/i.test(own)) return "Presidential election";
  const chamber = own.replace(/^The /, "").match(/^(.+?) elections?$/i)?.[1] ?? "";
  // "Uruguayan presidential", "United States Senate": the page already says which country.
  const words = chamber
    .replace(new RegExp(`^(?:${place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}|United States) `, "i"), "")
    .replace(/^\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)? (?=presidential|parliamentary|legislative|general|federal)/u, "");
  const kind = words || electionType || "National";
  return `${kind.charAt(0).toUpperCase()}${kind.slice(1)} election`;
}

const byDate = (a: ElectionLine, b: ElectionLine) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name);
const FACTBOOK = "cia_factbook";

const plainName = (name: string) => name.trim().toLowerCase().replace(/[’']/g, "'").replace(/^the /, "");
const officeAt = ({ slot }: FactbookChamber): Office => (slot === "upper" ? "upper" : "lower");
/**
 * The Factbook's entry for the chamber a row filled: the one of its name, or
 * the one it says was filled on that very day. Null when the two mean
 * different bodies: Guinea's elected assembly followed the appointed council
 * the Factbook still describes.
 */
const chamberIn = (factbook: readonly FactbookChamber[], office: Office, name: string, date: string) =>
  factbook.find((each) => plainName(each.name) === plainName(name)) ?? factbook.find((each) => officeAt(each) === office && each.lastVote !== null && partialDate(each.lastVote)?.date === date) ?? null;

function officeOf({ election }: Row, chambers: readonly Body[]): Office | null {
  const at = chambers.findIndex(({ id }) => id === election.bodyId);
  if (at >= 0) return at === 0 ? "lower" : "upper";
  if (election.electionType === "presidential" || /\bpresidential election/i.test(election.electionName ?? "")) return "executive";
  const named = chambers.findIndex(({ name }) => (election.electionName ?? "").includes(name));
  return named < 0 ? null : named === 0 ? "lower" : "upper";
}

/** A chamber on record. */
type Body = { id: string; name: string };

export interface ElectionContext {
  place: string;
  /** YYYY-MM-DD. */
  today: string;
  /** The chambers on record, the lower one first. */
  chambers?: readonly Body[];
  factbookChambers?: readonly FactbookChamber[];
  /** The votes the Factbook dates, behind and ahead. */
  factbookHeld?: readonly FactbookVote[];
  factbookExpected?: readonly FactbookVote[];
  factbookQuoted?: readonly QuotedVote[];
  /** The days on which those the Factbook names for the two highest posts took office. */
  inPostSince?: readonly string[];
  /** The days on which the presidents among them did. */
  presidentsSince?: readonly string[];
  /** How the Factbook says a president was chosen on a day, where it dates no such vote. */
  presidentBy?: (date: string) => string | null;
  /** Whether it counts a president's vote of that year in shares, so that voters cast it. */
  inShares?: (date: string) => boolean;
  /** Another day the Factbook gives a president's vote of the same year. */
  otherDay?: (date: string) => string | null;
  /** The years a president serves, where no source dates the vote after. */
  presidentServes?: number | null;
  /** The day that edition was archived. */
  edition?: string;
}

export interface CountryElections {
  held: ElectionLine[];
  /** A source dated them, the date is behind, and no result is on record. */
  passed: ElectionLine[];
  /** Still to come, the earliest first, one for each office. */
  ahead: ElectionLine[];
  /** Terms that have run out by Civica's count, where nobody dates the vote that ends them. No date was ever recorded for it. */
  termOver: ElectionLine[];
  /** Votes the Factbook expected before its edition was archived, for an office no source has a later vote or date for. */
  lapsed: ElectionLine[];
  /** What the Factbook says of a vote to come where it gives no date to read, for an office no source dates or has voted on since. */
  quoted: QuotedVote[];
}

/** The day after which the vote of a season is behind. */
const SEASON_END: Readonly<Record<string, string>> = { summer: "09-22", fall: "12-21", autumn: "12-21", winter: "12-31", late: "12-31", by: "12-31", "no later than": "12-31" };
/** Whether a date is behind today. One known only to its year is taken to stand at the middle of it, unless its word says that it comes later. */
function isBehind({ date, about }: Pick<ElectionLine, "date" | "about">, today: string): boolean {
  if (date.length === 4) return `${date}-${SEASON_END[about ?? ""] ?? "06-30"}` < today;
  return date < today.slice(0, date.length);
}

/**
 * Whether a line can be the vote for an office. A row may name none: "2026
 * Brazilian parliamentary election" is a vote for either chamber and for no
 * president. A general election can fill every office voters fill themselves.
 */
function mayFill({ office, name }: Pick<ElectionLine, "office" | "name">, wanted: Office, how: string | null = null): boolean {
  if (office !== null) return office === wanted;
  return wanted !== "executive" || (how === null && /^general\b/i.test(name));
}
const sameOffice = (a: ElectionLine, b: ElectionLine) => (a.office === null && b.office === null) || (b.office !== null && mayFill(a, b.office, b.how)) || (a.office !== null && mayFill(b, a.office, a.how));

/** Runoffs, repeats, and the days members of a second chamber are appointed belong to one vote. */
const ONE_VOTE_DAYS = 120;
const dayIn = (date: string) => Date.parse(date.padEnd(10, "-01").slice(0, 10));
/**
 * The chambers that were filled again after the last vote the Factbook's entry
 * on a legislature knows: what the entry says of its members is then said of
 * the ones before. The source now and then swaps the dates of two chambers, so
 * the later one stands for both.
 */
export function entryOvertaken(chambers: readonly FactbookChamber[], held: readonly ElectionLine[]): Set<FactbookChamber["slot"]> {
  const last = chambers.flatMap(({ lastVote }) => (lastVote && partialDate(lastVote)?.date) || []).sort().at(-1);
  if (!last) return new Set();
  return new Set(chambers.flatMap((chamber) => {
    const newest = held.find((line) => mayFill(line, officeAt(chamber)));
    return newest && (dayIn(newest.date) - dayIn(last)) / 86_400_000 > ONE_VOTE_DAYS ? [chamber.slot] : [];
  }));
}

/** Dates in order. Within a year, one that names its month comes before one that does not. */
const inTime = (a: ElectionLine, b: ElectionLine) => a.date.slice(0, 4).localeCompare(b.date.slice(0, 4)) || Number(a.date.length === 4) - Number(b.date.length === 4) || byDate(a, b);

/**
 * One country's elections by what is true of them today, from every source
 * that dates them. A published date stands before Civica's estimate for the
 * same office. The Factbook's expectation falls once that office has voted
 * again. A body whose members are all appointed has no election.
 */
export function electionLines(rows: readonly Row[], { place, today, chambers = [], factbookChambers = [], factbookHeld = [], factbookExpected = [], factbookQuoted = [], presidentBy = () => null, inShares = () => false, otherDay = () => null, presidentServes = null, inPostSince = [], presidentsSince: tookOffice = [], edition = today }: ElectionContext): CountryElections {
  const dated = rows.filter(({ election }) => election.electionDate);
  const borrowed = borrowedTurnouts(rows);
  const isDayOf = (day: string, office: Office) => dated.some((row) => String(row.election.electionDate).startsWith(day) && officeOf(row, chambers) === office);
  /** The Factbook's one entry, where the day of its last vote is the other chamber's: it then says how that one is filled. Turkmenistan's names the Assembly and describes the council. */
  const misplaced = factbookChambers.find(({ slot, lastVote }) => {
    const day = slot === "only" && lastVote !== null ? partialDate(lastVote)?.date : undefined;
    return day?.length === 10 && isDayOf(day, "upper") && !isDayOf(day, "lower");
  });
  const howFilled = (chamber: FactbookChamber | null): string | null =>
    chamber === null ? null : chamber.filled === "by appointment" ? APPOINTED : isUnelected(chamber) ? UNELECTED : chamber.direct === 0 && (chamber.filled === "indirectly" || /indirectly/.test(chamber.mix ?? "")) ? "indirect" : null;
  /** By today's rule, unless the vote itself shows that voters cast it, or another rule was in force. */
  const howPresident = (date: string, turnout: number | null): string | null => {
    const executive = factbookHeld.concat(factbookExpected).find((vote) => vote.office === "executive");
    const today = executive ? executive.how : presidentBy(date);
    return today === "indirect" && (turnout !== null || inShares(date)) ? null : today;
  };
  const line = (row: Row, state: ElectionLine["state"]): ElectionLine => {
    const office = officeOf(row, chambers);
    const at = office === "upper" ? 1 : 0;
    const date = String(row.election.electionDate).slice(0, 10);
    const turnout = row.election.turnoutPercent == null || borrowed.has(row.election.id) ? null : Number(row.election.turnoutPercent);
    const entry = office === "lower" || office === "upper" ? chamberIn(factbookChambers, office, chambers[at]?.name ?? "", date) : null;
    const chamber = misplaced ? (office === "upper" ? misplaced : null) : entry;
    const how = isVoteInBody(row.audit.jurisdiction?.slug, office, date) ? "indirect" : office === "executive" ? howPresident(date, turnout) : howFilled(chamber);
    const other = state === "held" && office === "executive" && how !== "indirect" ? otherDay(date) : null;
    return {
      id: row.election.id,
      name: electionName(row.election, place),
      date: state === "estimate" ? date.slice(0, 4) : date,
      about: null,
      turnout,
      source: row.audit.evidence?.sourceId ?? null,
      state,
      office,
      retrievedAt: row.audit.evidence?.retrievedAt ?? null,
      tentative: row.audit.sourceEventStatus === "tentative",
      url: row.eventSourceUrl ?? null,
      factbook: null,
      how,
      ...(chamber?.system && chamber.lastVote && partialDate(chamber.lastVote)?.date === date ? { system: chamber.system } : null),
      also: other ? { date: other, about: null } : null,
    };
  };
  const recorded = dated.filter(({ audit }) => audit.temporalClass === "historical").map((row) => line(row, "held"));
  const later = dated.filter(({ audit }) => audit.temporalClass === "source_dated_upcoming" || audit.temporalClass === "projection_due");
  const split = splitByElectionDate(later, ({ election, audit }) => ({ electionDate: election.electionDate, temporalClass: audit.temporalClass }), today);
  const voted = (each: ElectionLine) => !isRenewal(each);

  const ofFactbook = ({ office, name, date, about, how }: Pick<FactbookVote, "office" | "name" | "date" | "about" | "how">, state: ElectionLine["state"]): ElectionLine => ({ id: `factbook-${state}-${office}-${date}`, office, name, date, about, how, turnout: null, source: FACTBOOK, state, also: null, factbook: { date, about }, retrievedAt: edition, tentative: false, url: null });
  // Where no other source dates a vote this recent for an office, the Factbook's last one stands.
  const known = (vote: FactbookVote) =>
    vote.office === "executive"
      ? // A president whom the parliament elects is not elected on the day of the vote for the parliament.
        recorded.some((past) => (mayFill(past, "executive", vote.how) && past.date.slice(0, 4) >= vote.date.slice(0, 4)) || ((!vote.counted || (vote.how === "indirect" && past.office !== "executive")) && past.date === vote.date))
      : recorded.some((past) => mayFill(past, vote.office) && (!vote.whole || past.date.slice(0, 4) >= vote.date.slice(0, 4)));
  const extra = factbookHeld.filter((vote) => vote.date <= today && !known(vote)).map((vote) => ofFactbook(vote, "held"));
  const held = [...recorded, ...extra].sort((a, b) => byDate(b, a));

  const votedSince = (each: ElectionLine) => recorded.some((past) => sameOffice(past, each) && (past.date >= edition || past.date.slice(0, 4) === each.date.slice(0, 4)));
  const expected = factbookExpected.map((vote) => ofFactbook(misplaced && vote.office === "lower" ? { ...vote, how: null } : vote, "expected")).filter((each) => !votedSince(each));
  const passed = split.passed.map((row) => line(row, "passed")).filter((each) => voted(each) && !votedSince(each));
  const due = expected.filter((each) => isBehind(each, today) && each.date >= edition.slice(0, each.date.length) && !passed.some((row) => sameOffice(row, each) && row.date.slice(0, 4) === each.date.slice(0, 4)));
  const open = expected.filter((each) => !isBehind(each, today));

  const published = split.ahead.filter(({ audit }) => audit.temporalClass !== "projection_due").map((row) => line(row, "dated")).filter(voted);
  // A row for the parliament as a whole is the vote the Factbook lists chamber by chamber in that month.
  const isTwin = (a: ElectionLine, b: ElectionLine) => (a.office === null ? mayFill(a, b.office!, b.how) && a.date.startsWith(b.date) : a.office === b.office && a.date.slice(0, 4) === b.date.slice(0, 4));
  const twin = (a: ElectionLine) => open.find((b) => isTwin(a, b));
  const given = published.map((each) => {
    const other = twin(each);
    if (!other) return each;
    const factbook = { date: other.date, about: other.about };
    return { ...each, factbook, also: each.date.startsWith(other.date) ? null : factbook };
  });
  const stated = [...given, ...open.filter((each) => !published.some((row) => isTwin(row, each)))];
  // Only the year of an estimate is ever printed. Once the counted day is behind, the year would point at a date that has gone by.
  // A chamber renewed in parts votes more often than its members' terms run out, so the length of a term dates no vote.
  const inParts = (office: Office | null) => factbookChambers.some((chamber) => chamber.inParts && officeAt(chamber) === office);
  const isOver = ({ election }: Row) => String(election.electionDate).slice(0, 10) < today;
  const counted = [...split.ahead, ...split.lapsedEstimates].filter(({ audit }) => audit.temporalClass === "projection_due");
  const undated = (row: Row) => {
    const each = line(row, "estimate");
    return voted(each) && !inParts(each.office) && ![...stated, ...due].some((given) => each.office !== null && mayFill(given, each.office)) ? [each] : [];
  };
  const estimates = counted.filter((row) => !isOver(row)).flatMap(undated);
  const over = counted.filter(isOver).flatMap(undated).filter((each) => !passed.some((row) => sameOffice(row, each)) && !estimates.some(({ office }) => office === each.office));
  const isOpen = (office: Office) => ![...stated, ...passed, ...due, ...estimates].some((each) => mayFill(each, office));
  const votedIn = (office: Office, year: string) => held.some((past) => mayFill(past, office) && past.date.slice(0, 4) >= year);
  // The source sometimes dates the parliament's vote as the premier's, and leaves the parliament's own line as it was.
  const datedAsExecutive = (year: string) => factbookHeld.some(({ office, counted, date }) => office === "executive" && !counted && date.startsWith(year));
  // Somebody who took the post since is what came of an executive's vote, whether or not the source counts it: Switzerland names a new president each January.
  const lapsed = expected
    .filter((each) => isBehind(each, today)).filter(({ date, office }) => date < edition.slice(0, date.length) && isOpen(office!) && !votedIn(office!, date.slice(0, 4)) && (office === "executive" ? !inPostSince.some((since) => since >= date) : !datedAsExecutive(date.slice(0, 4))))
    .map((each): ElectionLine => ({ ...each, id: each.id.replace("expected", "lapsed"), state: "lapsed" }));
  /**
   * The vote for a president whom the source gives a term and no next date:
   * the last one and the length of that term, as for a chamber. Only where the
   * source knows who came of that vote: its term says nothing of a later
   * president, or of one who took the post in another way.
   */
  function presidentAfter(): ElectionLine[] {
    const last = held.find((past) => past.name === "Presidential election" && past.office === "executive");
    if (!presidentServes || !last || last.date.length < 10 || !isOpen("executive") || [...lapsed, ...factbookQuoted].some(({ office }) => office === "executive")) return [];
    const year = Number(last.date.slice(0, 4)) + presidentServes;
    const isKnown = tookOffice.some((since) => since >= last.date && dayIn(since) - dayIn(last.date) <= 366 * 86_400_000);
    return isKnown && last.date < edition && year >= Number(today.slice(0, 4)) ? [{ ...last, id: `term-${last.id}`, state: "estimate", date: String(year), how: howPresident(today, null), turnout: null, also: null, factbook: null, url: null }] : [];
  }
  // Words about a vote are answered by one held since, or in the very month they name.
  const answered = ({ office, text }: QuotedVote) => {
    const [months, years] = [monthsIn(text), text.match(/\b(?:19|20)\d\d\b/g) ?? []];
    return held.some((past) => months.includes(past.date.slice(0, 7)) || (mayFill(past, office) && past.date >= edition)) || (years.length > 0 && votedIn(office, years.toSorted().at(-1)!));
  };
  const president = presidentAfter();
  return {
    held,
    lapsed,
    quoted: factbookQuoted.filter((quote) => isOpen(quote.office) && !answered(quote)),
    passed: [...passed, ...due.map((each) => ({ ...each, state: "passed" as const }))].sort(byDate),
    // One vote per office: the ones after it follow from the length of its term.
    ahead: [...stated, ...estimates, ...president].sort(inTime).filter(({ office }, i, all) => office === null || all.findIndex((each) => each.office === office) === i),
    termOver: over.filter((each) => !isUpperBeside(each, over) && !isUpperBeside(each, estimates)),
  };
}

export const NO_ELECTIONS: CountryElections = { held: [], passed: [], ahead: [], termOver: [], lapsed: [], quoted: [] };

const isLower = ({ office }: ElectionLine) => office === "lower" || office === null;
/**
 * An estimate for an upper chamber, where the lower one has a line of its own.
 * An upper chamber often has a term of its own or is chosen by other bodies,
 * and is not what readers mean by a country's next election.
 */
const isUpperBeside = (line: ElectionLine, others: readonly ElectionLine[]) => line.state === "estimate" && line.office === "upper" && others.some(isLower);

export interface OutlookInput {
  place: string;
  rows: readonly Row[];
  /** The legislative bodies on record, in the record's own order. */
  bodies: readonly { id: string; name: string; chamberType: string | null }[];
  /** The Factbook's Government section, or the lines of it that `factbookVotes` and `chambersOf` read. */
  government: unknown;
  isOwnState: boolean;
  /** YYYY-MM-DD. */
  today: string;
  /** The day the Factbook's edition was archived. */
  edition: string;
}

/**
 * What a country voted on and votes on next, by the one rule every page
 * follows. Pages read it through `getElectionOutlooks`, never on their own.
 */
export function electionOutlook({ place, rows, bodies, government, isOwnState, today, edition }: OutlookInput): CountryElections {
  const lower = bodies.find(({ chamberType }) => chamberType === "lower") ?? bodies[0];
  const upper = bodies.find(({ chamberType, id }) => chamberType === "upper" && id !== lower?.id);
  return electionLines(rows, {
    place,
    today,
    edition,
    chambers: [lower, upper].filter((body) => body !== undefined),
    factbookChambers: chambersOf(government),
    factbookHeld: factbookVotes(government, "most recent election date", isOwnState),
    factbookExpected: factbookVotes(government, "expected date of next election", isOwnState),
    factbookQuoted: factbookQuotes(government, isOwnState),
    presidentsSince: presidentsSince(government),
    inPostSince: (["chief of state", "head of government"] as const).flatMap((post) => postOf(government, post)?.since ?? []),
    ...(isOwnState ? { presidentBy: (date: string) => howPresidentIsChosen(government, date), inShares: (date: string) => wasCountedInShares(government, date), otherDay: (date: string) => presidentsOtherDay(government, date), presidentServes: termToCount(government) } : null),
  });
}

/** The newest vote on record for a president or governor after the year whose result a page shows. */
export const voteAfter = (held: readonly ElectionLine[], year: number): ElectionLine | null => held.find((line) => mayFill(line, "executive") && Number(line.date.slice(0, 4)) > year) ?? null;

/** Said of a body nobody votes for: all its members are appointed, or none is elected. */
export const APPOINTED = "appointed";
export const UNELECTED = "not elected";
/** Whether a line is the day a body was renewed on without a vote. */
export const isRenewal = ({ how }: Pick<ElectionLine, "how">): boolean => how === APPOINTED || how === UNELECTED;

/** Whether voters cast this vote. Those of the United States vote for electors, and have a turnout. */
export const isPopular = ({ how }: Pick<ElectionLine, "how">): boolean => how === null || how === THROUGH_ELECTORS;

/**
 * The votes ahead by the day they fall on, the earliest first, and in each the
 * most exactly dated first: several bodies often vote together, and a source
 * may give one the day and another the month.
 */
export function votingDays(ahead: readonly ElectionLine[]): ElectionLine[][] {
  const days: ElectionLine[][] = [];
  let left = ahead.filter((line) => !isUpperBeside(line, ahead));
  while (left.length > 0) {
    const [first] = left;
    const day = left.filter(({ date }) => date === first.date || (first.date.length >= 7 && date.slice(0, 7) === first.date.slice(0, 7)));
    days.push(day.toSorted((a, b) => b.date.length - a.date.length));
    left = left.filter((line) => !day.includes(line));
  }
  return days;
}

/** The votes of the next date on record. */
export const nextElections = (ahead: readonly ElectionLine[]): ElectionLine[] => votingDays(ahead)[0] ?? [];

/** Expected this month by an edition that is months old: it may be over, or moved. */
export const isUnconfirmed = ({ state, date }: ElectionLine, today: string) => state === "expected" && date.length === 7 && today.startsWith(date);

/** What a date is worth, in the words every page uses. One that was held needs no remark. */
const REMARK: Readonly<Record<ElectionLine["state"], string | null>> = {
  held: null,
  dated: "on record, may change",
  expected: "expected by the CIA World Factbook",
  passed: "date passed, no result on record yet",
  lapsed: "expected by the CIA World Factbook, no result on record",
  estimate: "estimated from the length of the term",
};
/** Of a vote no other source on record dates, who does. */
export const remarkOn = ({ state, source, also, date, about }: ElectionLine): string | null =>
  state === "held" && source === FACTBOOK
    ? "dated by the CIA World Factbook"
    : // Of a year alone nobody can say that the day has passed.
      state === "passed" && date.length === 4 && about === null
      ? "due in that year, no result on record yet"
      : also ? `on record, while the Factbook gives ${datedWords(also)}` : REMARK[state];

/**
 * "only the month is known for the Senate election": said beside a day that a
 * source gives for one of several votes, so that the others do not borrow it.
 */
export function monthOnly(day: readonly ElectionLine[]): string | null {
  const less = day.filter(({ date }) => date.length < day[0].date.length);
  return less.length > 0 ? `only the month is known for the ${votesInWords(less, true)}` : null;
}

const BY = /^(?:by|no later than) /;
/** "The CIA World Factbook expected a Parliament election in 2025, and no result is on record." */
function lapsedInWords(lapsed: readonly ElectionLine[]): string {
  return [...Map.groupBy(lapsed, datedWords)]
    .map(([when, lines]) => `The CIA World Factbook expected the ${votesInWords(lines, true)} ${BY.test(when) ? "" : lines[0].date.length === 10 ? "on " : "in "}${when}, and no result is on record.`)
    .join(" ");
}

/** The source's own words on a vote it does not date: 'Of the presidential election the CIA World Factbook says: "postponed indefinitely".' */
const quotedInWords = (quoted: readonly QuotedVote[]): string =>
  [...Map.groupBy(quoted, ({ text }) => text)].map(([text, votes]) => `Of the ${joinWords(votes.map(({ name }) => insideSentence(name)))} the CIA World Factbook says: “${text}”.`).join(" ");

/** What the Factbook leaves open: votes it expected that nobody has written of since, and words of its own that hold no date. Empty where it leaves nothing open. */
export const unsettledInWords = ({ lapsed, quoted }: Pick<CountryElections, "lapsed" | "quoted">): string => [lapsedInWords(lapsed), quotedInWords(quoted)].filter(Boolean).join(" ");

/** Why a page gives no next election: what the Factbook leaves open, or that nobody dates one after those already due. */
export const whyNoNext = (unsettled: string, passed: readonly ElectionLine[]): string => unsettled || `no ${passed.length > 0 ? "later" : "source"} date and no estimate from the length of the term`;

/** The date as every page writes it, and "Est. 2031" for Civica's own count. */
export const whenInWords = (line: ElectionLine): string => (line.state === "estimate" ? `Est. ${line.date}` : datedWords(line));

/**
 * "Presidential, Senate and House of Representatives elections". A vote that
 * voters do not cast themselves says so. `inside` a sentence it has no capital
 * of its own, unless it opens with a name.
 */
export function votesInWords(lines: readonly ElectionLine[], inside = false): string {
  const how = [...new Set(lines.map((line) => line.how))].map((each) => ({ how: each, names: [...new Set(lines.filter((line) => line.how === each).map(({ name }) => name))] }));
  how.sort((a, b) => Number(b.names.includes("Presidential election")) - Number(a.names.includes("Presidential election")));
  const said = how.map(({ how: by, names }) => {
    const elections = names.filter((name) => / election$/.test(name)).map((name) => name.replace(/ election$/, "")).sort((a, b) => Number(b === "Presidential") - Number(a === "Presidential"));
    const votes = names.filter((name) => !/ election$/.test(name));
    const own = [...(elections.length > 0 ? [`${joinWords(elections.map((name, i) => (i === 0 ? name : insideSentence(name))))} election${elections.length > 1 ? "s" : ""}`] : []), ...votes.map(lowerFirst)];
    return `${joinWords(own)}${by ? ` (${by})` : ""}`;
  });
  const all = joinWords(said);
  return inside ? insideSentence(all) : all.charAt(0).toUpperCase() + all.slice(1);
}

/** The votes of the next date on record. One known only by its year may fall before a dated one of that year. */
export function thenInWords(lead: ElectionLine, later: readonly ElectionLine[]): string {
  const [{ date, state }] = later;
  const votes = votesInWords(later, true);
  const estimate = state === "estimate" ? " (an estimate)" : "";
  return date.length === 4 && lead.date.startsWith(date) ? `Also in ${date}: ${votes}${estimate}.` : `After it: ${votes}, ${datedWords(later[0])}${estimate}.`;
}
