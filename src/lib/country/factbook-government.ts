import { plainText, readSection } from "@/lib/almanac/read";

/**
 * Reads the few lines of the Factbook's Government section that a country page
 * needs as data: who holds the two highest posts, how many seats a chamber
 * has, and what the last presidential votes were. Everything else stays text.
 * A line that does not have the expected shape is left out, never repaired.
 */

type Stored = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Stored => typeof value === "object" && value !== null && !Array.isArray(value);

/** A field filled in to say that there is nothing to give. */
const NOTHING = /^N\/?A\.?$/;

/** One field of a heading, as display text: `fieldOf(government, "Executive branch", "cabinet")`. */
export function fieldOf(government: unknown, heading: string, field?: string): string | null {
  const entry = isRecord(government) ? government[heading] : undefined;
  if (!isRecord(entry)) return null;
  const value = field === undefined ? entry : entry[field];
  const text = isRecord(value) ? value.text : value;
  const shown = typeof text === "string" ? plainText(text) : "";
  return shown && !NOTHING.test(shown) ? shown : null;
}

/** The same field as one line, for reading by pattern. */
export const lineOf = (government: unknown, heading: string, field?: string): string | null =>
  fieldOf(government, heading, field)?.replace(/\s+/g, " ") ?? null;

const NUMERAL = /^[IVX]+$/;
/** Small words inside a name: "Alexander van der Bellen". */
const PARTICLE = /^(?:der|den|de|da|do|dos|das|del|of|al|bin|ibn)$/i;

/** "Yamandú ORSI Martínez" as people write it. The Factbook prints the family name in capitals. */
export function personInWords(name: string): string {
  const words = name.split(" ");
  return words
    .map((word, i) => {
      // "Charles III", but "XI Jinping" is a name.
      if (i > 0 && i === words.length - 1 && NUMERAL.test(word)) return word;
      if (i > 0 && PARTICLE.test(word) && word === word.toUpperCase()) return word.toLowerCase();
      return word
        .split("-")
        .map((part) =>
          /\p{Lu}{2}/u.test(part) && part === part.toUpperCase()
            ? part.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase())
            : part,
        )
        .join("-");
    })
    .join(" ");
}

/** The words of a name that the Factbook prints in capitals: the family name. */
const familyName = (name: string) =>
  personInWords(
    name
      .split(" ")
      .map((word) => word.replace(/,$/, ""))
      .filter((word) => word.length > 1 && /\p{L}{2}/u.test(word) && word === word.toUpperCase())
      .join(" "),
  );

export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** "September", or "Sep" as the source now and then writes it, from 0. Below 0 for any other word. */
const monthAt = (word: string) => {
  const name = word.toLowerCase();
  return MONTHS.findIndex((month) => month === name || (/^(?:[a-z]{3}|sept)$/.test(name) && month.startsWith(name)));
};

/** "1 March 2025" as 2025-03-01. Null for anything less exact. */
export function isoDateOf(text: string): string | null {
  const [, day, month, year] = text.match(/\b(\d{1,2}) ([A-Z][a-z]+) ((?:19|20)\d\d)\b/) ?? [];
  const index = monthAt(month ?? "");
  return index < 0 ? null : `${year}-${String(index + 1).padStart(2, "0")}-${day.padStart(2, "0")}`;
}

export interface FactbookPost {
  /** The post, in the source's words: "Crown Prince and Prime Minister". Empty where it prints the name alone. */
  title: string;
  person: string;
  /** The day the source gives, or its month or year: "2025-03-01", "2025-09" or "1997". They compare as text. */
  since: string | null;
  /** The last day of the term, for posts the source gives a period: "2026-03-31". */
  until: string | null;
  /** The others it names for a post they hold together: "and Co-prince Archbishop Ana Sample". */
  together?: readonly Pick<FactbookPost, "person" | "since">[];
  /** Everybody in a presidency of several members, each from the day of joining it, and who chairs it for a turn. */
  presidency?: { members: readonly Pick<FactbookPost, "person" | "since">[]; chair: Pick<FactbookPost, "person" | "since">; /** "8 months" */ turn: string | null };
}

/** The words a post can end with, as the Factbook prints them. */
const POST = new Set(["President", "Minister", "King", "Queen", "Emperor", "Sultan", "Amir", "Emir", "Prince", "Co-prince", "Duke", "Chancellor", "Premier", "Governor", "Administrator", "Executive", "Pope", "Chair", "Chairperson", "Chairman", "Chairwoman", "State", "Council", "Government", "Assembly", "Ministers", "Polynesia", "China", "Spain", "Taoiseach", "Mayor", "Leader", "Confederation", "Presidency", "Regent", "Homeland", "Forces", "City"]);
/** A rank before the name. It is no part of either. */
const RANK = /^(?:Gen|Capt|Col|Sr|Dr)\.$|^(?:Sir|General|Air|Vice-Marshal)$/;
const inCapitals = (word: string) => /\p{Lu}{2}/u.test(word) && word === word.toUpperCase();
/** Small words of a name: "Abd al-Fattah", "Ousmane ould Sample". */
const INSIDE_NAME = /^(?:al|el|bin|ibn|ibni|bint|der|den|de|da|do|dos|das|del|di|du|van|von|la|le|ould|and|of|the|y|e)$|^(?:al|el|d|o)[-’']/i;

/** Whether the words can be a person's name, and nothing else of the sentence came along. */
export const isName = (words: string) => {
  const each = words.split(" ");
  return each.length <= 9 && words.length <= 60 && /\p{L}{2}/u.test(words) && /^\p{Lu}/u.test(words) && each.every((word) => /^[“(]?\p{Lu}/u.test(word) || INSIDE_NAME.test(word)) && !/\b(?:for|Affairs|Commission|Committee|Council|Minister|President|Assembly|Presidency)\b/.test(words);
};

/**
 * "Crown Prince and Prime Minister MUHAMMAD bin Salman" as its title and its
 * name. The title ends with its last known word before the family name, which
 * the source prints in capitals. A line without a title is only a name.
 */
function titleAndName(who: string): { title: string; name: string } | null {
  const words = who.split(" ");
  const first = words.findIndex((word) => POST.has(word));
  if (first < 0) return { title: "", name: who };
  const family = words.findIndex((word, i) => i > first && inCapitals(word));
  const before = family < 0 ? words.length : family;
  let end = words.reduce((last, word, i) => (i < before && POST.has(word) ? i : last), first) + 1;
  // "Secretary of State for Foreign and Political Affairs".
  const remit = words.slice(end).join(" ").match(/^for (?:[A-Z][a-z]+ |and )+Affairs(?= )/)?.[0];
  if (remit) end += remit.split(" ").length;
  // "King Sultan IBRAHIM": the second is a style the king had before.
  if (words[end - 2] === "King" && words[end - 1] === "Sultan") end -= 1;
  const title = words.slice(0, end).join(" ");
  while (RANK.test(words[end] ?? "")) end += 1;
  const name = words.slice(end).join(" ");
  return name ? { title, name } : null;
}

function whenIn(text: string): string | null {
  const day = isoDateOf(text);
  if (day) return day;
  const [, month, year] = text.match(/(?:\b([A-Z][a-z]+) )?\b((?:19|20)\d\d)\b/) ?? [];
  if (!year) return null;
  const index = monthAt(month ?? "");
  return index < 0 ? year : `${year}-${String(index + 1).padStart(2, "0")}`;
}

/** What can stand between a name and its first day: "; also spelled Sample", or ", Jr.". */
const ASIDE = /; also (?:spelled|known as|called|referred to as) [^;(]*?(?=\s*\(since\b)|, (?:Jr|Sr)\.(?=\s*\(since\b)/;
/** "President, Presidential Council, Ana Sample": the body follows the post, and the name comes last. */
const BODY_AFTER = /^(\p{Lu}\p{L}+), ((?:\p{Lu}\p{L}+ )+Council), (?=\p{Lu})/u;

/** Null when the source names nobody, says the post is vacant, or gives a deputy in its place. */
export function postOf(government: unknown, field: "chief of state" | "head of government"): FactbookPost | null {
  const text = lineOf(government, "Executive branch", field);
  if (!text || /\bvacant\b/i.test(text)) return null;
  const until = text.match(/\(for the period [^)]*?[-–] ?(\d{1,2} [A-Z][a-z]+ \d{4})\)/)?.[1];
  const line = text.replace(/\s*\((?!since\b)[^)]*\)/g, "").replace(ASIDE, "").replace(BODY_AFTER, "$1 of the $2 ").trim().split(/\s*[;,]/)[0];
  const [who, since = ""] = line.split(/\s*\(since /);
  const read = titleAndName(who.replace(/^co-chiefs of state /, ""));
  if (!read || /^(?:Vice|Deputy)\b/.test(read.title) || !isName(read.name)) return null;
  const together = coHolders(read.title, text);
  const presidency = presidencyIn(read.title, text, lineOf(government, "Executive branch", "election/appointment process") ?? "");
  return { title: read.title, person: personInWords(read.name), since: whenIn(since), until: until ? isoDateOf(until) : null, ...(together.length > 0 ? { together } : null), ...(presidency ? { presidency } : null) };
}

/** The days on which the presidents the source names took office, in either of the two highest posts. */
export const presidentsSince = (government: unknown): string[] =>
  (["chief of state", "head of government"] as const).flatMap((field) => {
    const post = postOf(government, field);
    return post?.since?.length === 10 && /\bPresident\b/.test(post.title) ? [post.since] : [];
  });

/**
 * "Chairperson of the Presidency Ana SAMPLE (chairperson since 16 July 2025;
 * presidency member since 20 November 2018 - North seat); Leo EXAMPLE
 * (presidency member since 16 November 2022 - South seat)".
 */
function presidencyIn(title: string, text: string, process: string): FactbookPost["presidency"] | null {
  if (!/^Chair\w* of the Presidency$/.test(title)) return null;
  const clauses = [...text.matchAll(/([^();]+)\(([^)]*\bpresidency member since [^)]*)\)/g)].map(([, who, remark]) => ({
    person: who.trim().replace(`${title} `, ""),
    joined: whenIn(remark.split("presidency member since ")[1]),
    chairs: remark.match(/\bchairperson since ([^;]+)/)?.[1],
  }));
  const chair = clauses.find(({ chairs }) => chairs !== undefined);
  if (clauses.length < 2 || !chair || !clauses.every(({ person }) => isName(person))) return null;
  return {
    members: clauses.map(({ person, joined }) => ({ person: personInWords(person), since: joined })),
    chair: { person: personInWords(chair.person), since: whenIn(chair.chairs!) },
    turn: process.match(/\brotates every (\d+ months)\b/)?.[1] ?? null,
  };
}

/** An honorific between the post and the name: "Co-prince Archbishop Joan-Enric VIVES i Sicilia". */
const CLERICAL = /^(?:Archbishop|Bishop) /;

/** The other holders of a "co-" post, each under the same title in a clause of its own. */
function coHolders(title: string, text: string): Pick<FactbookPost, "person" | "since">[] {
  if (!/^co-/i.test(title)) return [];
  return text.split(/\s*;\s*/).slice(1).flatMap((clause) => {
    const [who, since = ""] = clause.replace(/^and /, "").split(/\s*\(since /);
    const name = who.startsWith(`${title} `) ? who.slice(title.length + 1).replace(CLERICAL, "") : "";
    // "Vives i Sicilia": the Catalan "i" joins two family names.
    return name && isName(name.replace(/ i (?=\p{Lu})/gu, " ")) ? [{ person: personInWords(name), since: whenIn(since) }] : [];
  });
}

export interface FactbookChamber {
  /** In English, as the source gives it first. */
  name: string;
  seats: number;
  /** Only when the source says how all of them are filled. */
  filled: "directly" | "indirectly" | "by appointment" | null;
  /** Seats the source says voters fill directly. */
  direct: number;
  /** The source's words when they are filled in several ways: "15 directly elected; 7 appointed". */
  mix: string | null;
  term: string | null;
  /** How voters elect it, in the source's words: "mixed system". */
  system: string | null;
  women: string | null;
  /** Its members are not all chosen at once: "partial renewal". A term then says nothing about when the next vote is. */
  inParts: boolean;
  /** When it was last filled, as printed: "11/20/2025", or a sentence. */
  lastVote: string | null;
  /** The source says that nobody sits there, and in which way. Its counts of members are then of nobody. */
  unseated: "had been dissolved" | "was not functional" | null;
  slot: "lower" | "upper" | "only";
}

const CHAMBERS = [
  ["Legislative branch - lower chamber", "lower"],
  ["Legislative branch - upper chamber", "upper"],
  ["Legislative branch", "only"],
] as const;

const PARTY_LIST = "parties elected and seats per party";

/** The anchor of the Factbook's own list of parties and seats in the Almanac, when it has one: the line itself, which every way of setting its heading prints. */
export function partyListAnchor(government: unknown): string | null {
  const entries = readSection("government", government);
  for (const [heading] of CHAMBERS) {
    if (!lineOf(government, heading, PARTY_LIST)) continue;
    const line = entries.find(({ name }) => name === heading.toLowerCase())?.leaves.find(({ field }) => field === PARTY_LIST);
    return line ? `#${line.id}` : null;
  }
  return null;
}

/** A name without its local form: "General Assembly (Asamblea General)", or "Parlement - Parliament". */
export function englishName(name: string): string {
  // "Cocos (Keeling) Islands Shire Council" keeps its brackets: they stand inside the name.
  const parts = name.replace(/\s*\(.*\)$/, "").replace(/^The /, "").replace(/ or \p{Lu}[\p{L}]*$/u, "").split(/ [-–] /);
  const own = (parts.find((part) => /\b(?:Parliament|Assembly|Congress|Council)\b/.test(part)) ?? parts[0]).trim();
  // A few entries give the name in French alone.
  return own.replace(/^Parlement\b.*$/, "Parliament").replace(/^Législature nationale$/, "National Legislature");
}

const daysIn = (text: string): string[] => [...text.matchAll(/\b\d{1,2} [A-Z][a-z]+ (?:19|20)\d\d\b/g)].flatMap(([day]) => isoDateOf(day) ?? []);

/**
 * Whether the source says that a chamber has no members. Its own heading may
 * say so, in a remark or after the day of its last vote; the heading of the
 * whole legislature counts where it names the chamber. A dissolution before
 * the chamber was last filled is of the one it replaced.
 */
function unseatedIn(government: unknown, heading: string, name: string): FactbookChamber["unseated"] {
  const filled = daysIn(lineOf(government, heading, "most recent election date")?.replace(/\(.*/, "") ?? "").toSorted().at(-1) ?? "";
  const own = ["note", "most recent election date"].map((field) => fieldOf(government, heading, field) ?? "");
  const shared = heading === "Legislative branch" ? "" : (fieldOf(government, "Legislative branch", "note") ?? "");
  const clauses = [...own.join("\n").split(/\n|; /), ...shared.split(/\n|; /).filter((clause) => clause.includes(name))];
  for (const clause of clauses) {
    const state = /\bnot functional\b/i.test(clause) ? "was not functional" : /\bdissolved\b(?! the government\b)/i.test(clause) ? "had been dissolved" : null;
    const day = daysIn(clause).at(-1);
    if (state && (day === undefined || day > filled)) return state;
  }
  return null;
}

/** Whether the source names appointed seats and no elected one, without saying how the rest are filled: "33 (11 appointed)", beside the principal chiefs of Lesotho. */
export const isUnelected = ({ filled, direct, mix }: Pick<FactbookChamber, "filled" | "direct" | "mix">): boolean => filled === null && direct === 0 && mix !== null && /\bappointed\b/.test(mix) && !/\belected\b/.test(mix);

export function chambersOf(government: unknown): FactbookChamber[] {
  return CHAMBERS.flatMap(([heading, slot]): FactbookChamber[] => {
    const seats = lineOf(government, heading, "number of seats");
    // Libya's one chamber is named as a chamber, and its legislature not at all.
    const name = (slot === "only" ? lineOf(government, heading, "legislature name") : null) ?? lineOf(government, heading, "chamber name");
    const count = Number(seats?.match(/^[\d,]+/)?.[0].replaceAll(",", ""));
    if (!seats || !name || !(count > 0)) return [];
    const how = seats.match(/^[\d,]+ \((?:all )?(directly elected|indirectly elected|appointed)\)$/)?.[1];
    // The Holy See's commission is its cabinet too, and only that line says who fills it.
    const named = !how && lineOf(government, "Executive branch", "cabinet")?.startsWith(`${englishName(name)} appointed by `) ? "appointed" : how;
    const mix = seats.match(/\(([^)]*\d[^)]*)\)$/)?.[1] ?? null;
    return [
      {
        direct: how === "directly elected" ? count : Number(mix?.match(/(\d[\d,]*) directly elected/)?.[1].replaceAll(",", "") ?? 0),
        mix,
        name: englishName(name),
        seats: count,
        filled: named === "directly elected" ? "directly" : named === "indirectly elected" ? "indirectly" : named === "appointed" ? "by appointment" : null,
        term: lineOf(government, heading, "term in office"),
        system: lineOf(government, heading, "electoral system"),
        women: lineOf(government, heading, "percentage of women in chamber"),
        inParts: /^partial\b/i.test(lineOf(government, heading, "scope of elections") ?? ""),
        lastVote: lineOf(government, heading, "most recent election date"),
        unseated: unseatedIn(government, heading, englishName(name)),
        slot,
      },
    ];
  });
}

export interface CandidateShare {
  id: string;
  name: string;
  /** Family name, for small screens. */
  short: string;
  party: string | null;
  /** Percent of the vote, as printed. */
  share: number;
  /** The source's own remainder: "other", or votes for nobody. */
  remainder: boolean;
}

export interface PresidentialVote {
  year: number;
  /** The office as the source names it: "president", or "governor" in some territories. */
  office: string;
  /** The first round, or the only one. */
  first: CandidateShare[];
  runoff: CandidateShare[] | null;
  /** Id of the person the source says was elected. */
  elected: string | null;
}

const idOf = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** "A (X) 46.2%, B (Y) 28.2%, other 8.7%". Null unless every word of the list is accounted for. */
function sharesIn(list: string): CandidateShare[] | null {
  const shares: CandidateShare[] = [];
  const rest = list.replace(/\s*[,;]?\s*([^%()]+?)\s*(?:\(([^)]*)\))?\s*(\d+(?:\.\d+)?)\s?%(?:\s*\(([^)]*)\))?/gy, (_, name: string, before: string | undefined, share: string, after: string | undefined) => {
    const words = name.trim();
    // "35 other candidates 29.1%" is a remainder too.
    const nobody = words.match(/^(?:\d+ )?(others?|invalid|neither|blank|none)\b/i)?.[1];
    const remainder = nobody !== undefined;
    const shown = nobody ? `${nobody.charAt(0).toUpperCase()}${nobody.slice(1).toLowerCase()}` : personInWords(words);
    shares.push({
      id: idOf(nobody ?? words),
      name: shown,
      short: remainder ? shown : familyName(words) || shown,
      // "Ana SAMPLE 23.8% (GL)": now and then the party follows the share. "(2019)" is no party.
      party: remainder ? null : (before ?? after?.replace(/^\d+$/, ""))?.trim() || null,
      share: Number(share),
      remainder,
    });
    return "";
  });
  const sum = shares.reduce((total, { share }) => total + share, 0);
  const people = shares.filter(({ remainder }) => !remainder);
  const honest = people.length >= 2 && sum <= 100.5 && new Set(shares.map(({ id }) => id)).size === shares.length && people.every(({ name }) => /\p{L}{2}/u.test(name) && !/\d/.test(name));
  return honest && /^[\s.,;)]*$/.test(rest) ? shares : null;
}

/** The entries of "2024: … 2020: …", each with its year. One is printed "2025- …". */
export function resultsByYear(government: unknown): { year: number; body: string }[] {
  const parts = (lineOf(government, "Executive branch", "election results") ?? "").split(/(?:^|\s)((?:19|20)\d\d)(?:\s?:|-(?=\s))\s*/).slice(1);
  return parts.flatMap((part, i) => (i % 2 === 0 ? [{ year: Number(part), body: (parts[i + 1] ?? "").replace(/;?\s*note\s*[-–:].*$/i, "").trim() }] : []));
}

/** The shares of one entry, or null when a part of them cannot be placed. */
function voteIn({ year, body }: { year: number; body: string }): PresidentialVote | null {
  const [, winner, office] = body.match(/^(.+?) (?:re)?elected (president|governor)\b/) ?? [];
  if (!winner) return null;
  const listAfter = (label: RegExp) => {
    const found = body.match(new RegExp(`[;:] percent(?:age)?(?: of)? (?:the )?(?:popular |valid )?votes?(?: cast)?${label.source} ?- ?(.+?)(?=[;:] percent(?:age)? (?:of|vote)|$)`));
    if (!found) return null;
    // What follows a list may be about somebody else's post: "…; on 16 February, Tom EXAMPLE reappointed prime minister".
    const [list, ...rest] = found[1].split(";");
    return sharesIn(rest.join().includes("%") ? found[1] : list);
  };
  const one = listAfter(/(?: in)? (?:the )?first round/);
  const two = listAfter(/(?: in)? (?:the )?second round/);
  const only = listAfter(/(?: in one round)?/);
  // A runoff without its first round, or the other way round, is half a story: it is left to the text.
  const known = new Set(one?.map(({ id }) => id));
  const joined = two?.every(({ id, remainder }) => remainder || known.has(id));
  const rounds = one && two && joined ? { first: one, runoff: two } : only && !/second round|runoff/.test(body) ? { first: only, runoff: null } : null;
  if (!rounds) return null;
  const wanted = idOf(winner);
  return { year, office, ...rounds, elected: (rounds.runoff ?? rounds.first).find(({ id }) => id === wanted)?.id ?? null };
}

/**
 * The presidential votes whose shares the Factbook prints in full, newest
 * first. Votes inside a parliament or an electoral college are not among them.
 */
export const presidentialVotes = (government: unknown): PresidentialVote[] =>
  resultsByYear(government)
    .flatMap((entry) => voteIn(entry) ?? [])
    .sort((a, b) => b.year - a.year);

/** An entry about a post that no president or governor holds. */
const ofAnotherPost = (body: string) => /\belected (?:as )?(?:the )?(?:prime minister|premier|chancellor|taoiseach|chief minister)\b/i.test(body) && !/\belected (?:as )?(?:the )?(?:president|governor)\b/i.test(body);

/**
 * The newest presidential vote, in the source's words, when its shares could
 * not be read and those of an older one could. Without it the older vote
 * would pass for the last.
 */
export function unreadVote(government: unknown): { year: number; text: string } | null {
  const [read] = presidentialVotes(government);
  const newest = resultsByYear(government)
    .filter(({ body }) => body && !ofAnotherPost(body))
    .toSorted((a, b) => b.year - a.year)[0];
  return read && newest && newest.year > read.year ? { year: newest.year, text: newest.body } : null;
}

/** The days of the newest vote's rounds, when the source prints them: "27 October 2024, with a runoff on 24 November 2024". */
export function presidentialVoteDates(government: unknown): { first: string; runoff: string | null } | null {
  const text = lineOf(government, "Executive branch", "most recent election date");
  const [, first, runoff] = text?.match(/^(\d{1,2} [A-Z][a-z]+ \d{4})(?:,? (?:with a )?(?:a )?runoff(?: held)?(?: on)? (\d{1,2} [A-Z][a-z]+ \d{4}))?/) ?? [];
  return first ? { first, runoff: runoff ?? null } : null;
}
