import { chambersOf, englishName, isoDateOf, isUnelected, lineOf, MONTHS, resultsByYear } from "./factbook-government";

/**
 * The votes the Factbook dates: the last one of each office and chamber, and
 * the next one it expects. It writes them in many ways. A date this file
 * cannot read is left to the text, never guessed.
 */

export type Office = "executive" | "lower" | "upper";

export interface FactbookVote {
  office: Office;
  /** "Presidential election", "Senate election", "Vote for chief minister". */
  name: string;
  /** As exact as the source: "2029-10-28", "2027-04" or "2028". They compare as text. */
  date: string;
  /** The word before the date that belongs to it: "by" or "spring". */
  about: string | null;
  /** How the body is filled when voters do not elect it themselves. */
  how: string | null;
  /** The source also prints a result for that year. It sometimes gives an executive the date of its parliament's vote. */
  counted: boolean;
  /** The date of the whole legislature. Of two chambers the source sometimes swaps the dates, so there another source goes first. */
  whole: boolean;
}

/** What the Factbook says of a vote to come in words that hold no date this file can read. */
export interface QuotedVote {
  office: Office;
  name: string;
  text: string;
}

export const THROUGH_ELECTORS = "through electors";
const PRESIDENTIAL = "Presidential election";

const month = (name: string) => String(MONTHS.indexOf(name.toLowerCase()) + 1).padStart(2, "0");
const NAMED = "(January|February|March|April|May|June|July|August|September|October|November|December)";
/** Words before a date that belong to it. */
const ABOUT = /^(?:by|no later than|early|late|mid|spring|summer|fall|autumn|winter)[ -]/i;

/** Every month a text names with its year: "2025-12" for "late December 2025". */
export const monthsIn = (text: string): string[] => [...text.matchAll(new RegExp(`\\b${NAMED} ((?:19|20)\\d\\d)\\b`, "g"))].map(([, name, year]) => `${year}-${month(name)}`);

/** The first date of a line, and the word before it that says more. */
export function partialDate(text: string): { date: string; about: string | null } | null {
  // "Scheduled for 2015 but has been postponed multiple times, currently to be held in December 2026": the last word on it.
  const line = text.trim().replace(/^.*\b(?:currently|now) (?:to be held|scheduled|planned|expected)(?: (?:in|on|for))? /i, "");
  if (/\(postponed\)$/i.test(line)) return null;
  const about = line.match(ABOUT)?.[0] ?? "";
  const own = line.slice(about.length);
  const read = (): string | null => {
    const day = own.match(new RegExp(`^\\d{1,2} ${NAMED} (?:19|20)\\d\\d\\b`));
    if (day) return isoDateOf(day[0]);
    // "30-31 August 2021": the month is sure, one day is not.
    const days = own.match(new RegExp(`^\\d{1,2}(?:[-–]| and )\\d{1,2} ${NAMED} ((?:19|20)\\d\\d)\\b`));
    if (days) return `${days[2]}-${month(days[1])}`;
    // "31 March and 21 April 2019" or "24 April and 8 May 2024": two rounds across two months; take the decisive month.
    const twoMonths = own.match(new RegExp(`^\\d{1,2} ${NAMED}(?:[-–]| and )\\d{1,2} ${NAMED} ((?:19|20)\\d\\d)\\b`));
    if (twoMonths) return `${twoMonths[3]}-${month(twoMonths[2])}`;
    const months = own.match(new RegExp(`^${NAMED} ((?:19|20)\\d\\d)\\b`));
    if (months) return `${months[2]}-${month(months[1])}`;
    const figures = own.match(/^(\d{1,2})\/((?:19|20)\d\d)\b/);
    if (figures && Number(figures[1]) <= 12) return `${figures[2]}-${figures[1].padStart(2, "0")}`;
    const year = own.match(/^((?:19|20)\d\d)(?=$|[,;:( ])/);
    return year?.[1] ?? null;
  };
  const date = read();
  if (date) return { date, about: about.slice(0, -1).toLowerCase() || null };
  // "Held in 4 rounds on 16, 23, and 30 May and 4 June 2022": the year at least, unless nothing was held.
  if (/\bnot (?:held|been)\b|postponed|scheduled|supposed|delayed|announced|\bset\b/i.test(line)) return null;
  const [, only] = line.match(/^held\b[^;]*?\b((?:19|20)\d\d)\b/i) ?? [];
  return only ? { date: only, about: null } : null;
}

/** Every day a line on a last vote names: both rounds, and "16, 23, and 30 May and 4 June 2022". */
export function factbookDays(line: string | null): string[] {
  let year = "";
  const days: string[] = [];
  // From the end, because a year stands after the last of several months.
  for (const [, listed, name, own] of [...(line ?? "").matchAll(new RegExp(`((?:\\d{1,2}(?:,? and |, |[-–]))*\\d{1,2}) ${NAMED}(?: ((?:19|20)\\d\\d))?`, "g"))].toReversed()) {
    year = own ?? year;
    if (year) days.push(...listed.split(/\D+/).map((day) => `${year}-${month(name)}-${day.padStart(2, "0")}`));
  }
  return days;
}

/** "president: February 2027 chancellor: 6 May 2029" as its parts. A line without a label has one part. */
function labelled(text: string): { label: string | null; rest: string }[] {
  const parts = text.split(/(?:^|\s)([a-z][a-z- ]{4,24}?):\s/i);
  if (parts.length < 3) return [{ label: null, rest: text }];
  const found: { label: string | null; rest: string }[] = [];
  for (let i = 1; i + 1 < parts.length; i += 2) found.push({ label: parts[i].trim().toLowerCase(), rest: parts[i + 1] });
  return found;
}

const OFFICE = /\b(secretary of state|president of (?:New Caledonia|(?:the )?Territorial Council)|Territorial Council president|chief of state|co-chiefs of state|head of government|prime minister|chief minister|chief executive|chancellor|premier|governor|island mayor|king|president|presidential|presidency)\b/i;

/** "President is appointed by the national assembly for one six-year term". A vice president appointed by the president is no such thing. */
const BY_PARLIAMENT = /^(?:the )?president (?:is |was )?(?:appointed|chosen) by (?:the )?(?:national assembly|parliament|assembly|congress|senate|legislature)\b/i;
/** "prior to the military takeover in 2021, president was indirectly elected": the rule of the votes before that year. */
const UNTIL = /^prior to\b[^,]*?\b((?:19|20)\d\d)\b/i;

/** Which office the executive's vote fills, and whether voters fill it themselves: by today's rule, or by the one the source gives for the votes before a year. */
function executiveVote(government: unknown, label: string | null, isOwnState: boolean, date?: string): { name: string; how: string | null; clause?: string } {
  const process = lineOf(government, "Executive branch", "election/appointment process") ?? "";
  const all = process.replace(/\s*\([^)]*\)/g, "").split(/;\s*/).filter((clause) => /\b(?:elected|elects|chosen by)\b/i.test(clause) || BY_PARLIAMENT.test(clause));
  const then = date === undefined ? [] : all.filter((clause) => date.slice(0, 4) < (clause.match(UNTIL)?.[1] ?? ""));
  const clauses = then.length > 0 ? then : all.filter((clause) => !/^(?:previously|formerly|prior to)\b/i.test(clause));
  const officeIn = (clause: string) => {
    // "Following elections, the monarch proposes as president…, who is elected by Congress": not a head of state.
    if (/^following\b/i.test(clause)) return "head of government";
    const office = clause.match(OFFICE)?.[1] ?? null;
    return office && / of (?!state\b)| President|council/i.test(office) ? office : (office?.toLowerCase() ?? null);
  };
  // The vote for the president of France or of the United States is not a territory's own.
  const own = clauses.filter((clause) => isOwnState || !/French president|^president and vice president\b|National People/i.test(clause));
  // "Following the parliamentary election, the largest party usually elects the chancellor" names the office after the verb.
  const elects = (each: string) => label !== null && new RegExp(`\\belects [^,]*\\b${label}\\b`, "i").test(each);
  const clause = own.find((each) => label !== null && (officeIn(each) === label || elects(each))) ?? (label === null || !isOwnState ? own[0] : undefined);
  const office = label === "gubernatorial" ? "governor" : (label ?? (clause ? officeIn(clause) : null));
  const byAnotherBody = /\bindirectly elected\b|\belects\b|\b(?:elected|chosen) (?:for [^,]*? )?by (?:(?:its|the|an?) )?(?:\p{Lu}|\d+-member|electoral college|members|and from)/u;
  const direct = clause === undefined || !(byAnotherBody.test(clause) || BY_PARLIAMENT.test(clause));
  const how = direct ? null : /electors chosen from each state/i.test(clause) ? THROUGH_ELECTORS : "indirect";
  if (office === "president" || office === "presidential" || office === "presidency") return { name: PRESIDENTIAL, how, clause };
  return { name: office ? `Vote for ${/^co-|^king/.test(office) ? `the ${office}` : office}` : "Vote for the executive", how };
}

/** A body whose vote the source counts in a result: "Assembly vote - 71", "Federal Parliament percent of vote". */
const IN_A_BODY = /\b(?:Assembly|Parliament|Congress|Council|Senate|Staten|college)\b/i;

/**
 * How a state's president is chosen: "indirect" by a parliament or a college,
 * null by the voters or where the source does not say. With a date, by the
 * rule the source gives for the votes of that time.
 */
export const howPresidentIsChosen = (government: unknown, date?: string): string | null => executiveVote(government, "president", true, date).how;

/** Whether the source counts the president's vote of a year in shares of the vote. Then voters cast it, whatever the rule is today. */
export const wasCountedInShares = (government: unknown, date: string): boolean =>
  resultsByYear(government).some(({ year, body }) => String(year) === date.slice(0, 4) && /\bpercent of (?:the )?(?:popular )?vote\b/.test(body) && !IN_A_BODY.test(body));

/**
 * Another day the source gives the president's vote of the same year. Not
 * where that vote had a second round, which the source may date instead of the
 * first, nor where a parliament voted, in one ballot or in several.
 */
export function presidentsOtherDay(government: unknown, date: string): string | null {
  const line = lineOf(government, "Executive branch", "most recent election date");
  const last = line === null ? undefined : partialDate(line)?.date;
  if (last?.length !== 10 || last.slice(0, 4) !== date.slice(0, 4) || factbookDays(line).includes(date) || howPresidentIsChosen(government) === "indirect") return null;
  return resultsByYear(government).some(({ year, body }) => String(year) === date.slice(0, 4) && /\bsecond round\b|\brun-?off\b/i.test(body)) ? null : last;
}

const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight"];
/** The years a president serves, where the source says so: "for a single 7-year term", "for one six-year term". */
export function presidentsTerm(government: unknown): number | null {
  const [, figure] = executiveVote(government, "president", true).clause?.match(/\bfor (?:an?|one) (?:single )?(\d+|[a-z]+)-year\b/i) ?? [];
  if (!figure) return null;
  const years = /^\d+$/.test(figure) ? Number(figure) : NUMBERS.indexOf(figure.toLowerCase()) + 1;
  return years > 0 ? years : null;
}

/**
 * The same, where the source leaves the next vote for a president open. Its
 * own word on that vote stands before any count: "TBD" says that nobody knows.
 */
export function termToCount(government: unknown): number | null {
  const expected = lineOf(government, "Executive branch", EXPECTED);
  return expected === null || partialDate(expected) ? presidentsTerm(government) : null;
}

const CHAMBERS = [
  ["Legislative branch - lower chamber", "lower", "lower"],
  ["Legislative branch - upper chamber", "upper", "upper"],
  ["Legislative branch", "only", "lower"],
] as const;

const EXPECTED = "expected date of next election";
/** A field filled in to say nothing. */
const SAYS_NOTHING = /^(?:n\/?a|tbd|unknown|none)\.?$/i;

/** Every vote the Factbook dates in one place, in one of its two fields. */
export const factbookVotes = (government: unknown, field: "most recent election date" | typeof EXPECTED, isOwnState: boolean): FactbookVote[] => readVotes(government, field, isOwnState).votes;

/** What it says of votes to come without a date that can be read. The words are the source's own. */
export const factbookQuotes = (government: unknown, isOwnState: boolean): QuotedVote[] => readVotes(government, EXPECTED, isOwnState).quotes;

function readVotes(government: unknown, field: "most recent election date" | typeof EXPECTED, isOwnState: boolean): { votes: FactbookVote[]; quotes: QuotedVote[] } {
  const votes: FactbookVote[] = [];
  const quotes: QuotedVote[] = [];
  const add = (text: string, vote: Omit<FactbookVote, "date" | "about">) => {
    const date = partialDate(text);
    if (date) votes.push({ ...vote, ...date });
    else if (!SAYS_NOTHING.test(text.trim())) quotes.push({ office: vote.office, name: vote.name, text: text.trim() });
  };
  const executive = lineOf(government, "Executive branch", field);
  if (executive) {
    const parts = labelled(executive);
    const results = lineOf(government, "Executive branch", "election results") ?? "";
    for (const { label, rest } of parts) {
      // Hong Kong's page also dates the vote for the president of China.
      if (label === "president" && !isOwnState && parts.length > 1) continue;
      const date = partialDate(rest)?.date;
      const year = date?.slice(0, 4);
      const { name, how } = executiveVote(government, label, isOwnState, date);
      add(rest, { office: "executive", name, how, counted: year !== undefined && results.includes(`${year}:`), whole: false });
    }
  }
  const known = chambersOf(government);
  for (const [heading, slot, office] of CHAMBERS) {
    const chamber = known.find((each) => each.slot === slot);
    const text = lineOf(government, heading, field);
    // Members who are all appointed, or of whom none is elected, are not voted for. The source still gives most of them a date: the day the next ones are due.
    if (!text || chamber?.filled === "by appointment" || (chamber && isUnelected(chamber))) continue;
    // A parliament that was dissolved keeps its next date, and may have lost its seats or its name with the rest of the entry.
    const listed = chamber?.name ?? lineOf(government, heading, "chamber name") ?? lineOf(government, heading, "legislature name");
    add(text, { office, name: `${listed ? englishName(listed) : "Legislative"} election`, how: chamber && chamber.direct === 0 && (chamber.filled === "indirectly" || /indirectly/.test(chamber.mix ?? "")) ? "indirect" : null, counted: false, whole: slot === "only" });
  }
  return { votes: votes.filter((vote) => !isParliamentsDay(vote, votes, government)), quotes };
}

/** How long before the end of a term its vote can be: nobody dates one more than a year early. */
const EARLIEST_YEARS = 1;
/**
 * Whether the date in the executive's field is the parliament's. While an
 * interim premier serves until a parliamentary vote, the source prints that
 * day there. A president whom a parliament or a college elects for a fixed
 * term is not up for election then, unless the term ends about that time. A
 * president the voters elect may well stand on the same day.
 */
function isParliamentsDay(vote: FactbookVote, votes: readonly FactbookVote[], government: unknown): boolean {
  if (vote.office !== "executive" || vote.name !== PRESIDENTIAL || vote.how !== "indirect" || vote.date.length !== 10) return false;
  if (!votes.some(({ office, date }) => office !== "executive" && date === vote.date)) return false;
  const years = presidentsTerm(government) ?? 0;
  const last = partialDate(lineOf(government, "Executive branch", "most recent election date") ?? "")?.date;
  return years > 0 && last !== undefined && last < vote.date && `${Number(last.slice(0, 4)) + years - EARLIEST_YEARS}${last.slice(4)}` > vote.date;
}

/**
 * Whether the Factbook knows a vote that filled one of the two highest posts
 * anew after one day and by another: for a president, or for the parliament a
 * premier answers to. It prints the last vote of each body and the years of
 * the results for the executive, so a false answer only means that it is not
 * said here.
 */
export function votedBetween(government: unknown, post: "head_of_state" | "head_of_government", from: string, to: string): boolean {
  const lastIn = (heading: string) => partialDate(lineOf(government, heading, "most recent election date") ?? "")?.date;
  const chief = lineOf(government, "Executive branch", post === "head_of_state" ? "chief of state" : "head of government") ?? "";
  const ofVoters = /\bPresident\b/.test(chief);
  const dates = ofVoters ? [lastIn("Executive branch")] : ["Legislative branch", "Legislative branch - lower chamber"].map(lastIn);
  const years = ofVoters ? [...(lineOf(government, "Executive branch", "election results") ?? "").matchAll(/(?:^|\s)((?:19|20)\d\d)\s?:/g)].map(([, year]) => year) : [];
  return dates.some((date) => date !== undefined && date.length > 4 && date > from && date <= to) || years.some((year) => year > from.slice(0, 4) && year <= to.slice(0, 4));
}
