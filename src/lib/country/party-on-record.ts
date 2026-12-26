import captured from "@/lib/factbook/party-memberships.captured.json";
import { currentParty, type PartyMembership } from "@/lib/factbook/party-membership";
import { fieldOf, resultsByYear } from "./factbook-government";
import { sameName, type LeaderRow } from "./leaders";

/**
 * The party of somebody in one of the two highest posts, only where the record
 * can be believed. The importer once took any party Wikidata names without an
 * end, so one of thirty years ago can stand for today's. Two things tell:
 *
 * - The Factbook prints beside each candidate the party they stood for. Where
 *   it names the one on record, that one stands. Where it names another, no
 *   page gives a party as theirs, and the Factbook's stands as what it is: the
 *   party of a dated result.
 * - Everybody's memberships as Wikidata had them on the day in the file (CC0),
 *   read by the importer's own rule. A stored party that this reading does not
 *   give is left out. A party stored since, which the file does not know, is
 *   the importer's later word and stands.
 */
const MEMBERSHIPS: Readonly<Record<string, readonly PartyMembership[]>> = captured.people;

/** When each party on file that is gone came to an end. */
const ENDED = new Map(Object.values(MEMBERSHIPS).flatMap((memberships) => memberships.flatMap(({ party, partyEnded }) => (partyEnded ? [[party, partyEnded] as const] : []))));

const INDEPENDENT = /^(?:independent(?: politician| candidate)?|ind\.?|non-?partisan(?:ism)?|unaffiliated)$/i;

const wordsOf = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1);
const plain = (name: string) => wordsOf(name).join(" ");
/** Words many parties share: one of them in two names says nothing. */
const COMMON = new Set(["the", "and", "for", "of", "or", "an", "party", "movement", "union", "front", "alliance", "coalition", "national", "democratic", "peoples", "new", "united"]);
/** "Labour" and "Labor", "Revolution" and "Revolutionary", "Timor" and "Timorese". */
const alike = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 4) === b.slice(0, 4));
const shareWord = (a: readonly string[], b: readonly string[]) => a.some((word) => !COMMON.has(word) && b.some((other) => alike(word, other)));

interface ListedParty {
  /** Its name in English: "Democratic Front". */
  name: string;
  /** Its abbreviation: "DF". */
  short: string | null;
  /** The words of the whole line, with other names in brackets. */
  words: string[];
}

/** The Factbook's own list of parties, one to a line: "Labor Party (Partit Laburista) or PL". */
function partiesIn(government: unknown): ListedParty[] {
  return (fieldOf(government, "Political parties") ?? "").split("\n").flatMap((line) => {
    const [, name, short] = line.replace(/\s*\([^)]*\)/g, "").replace(/;.*$/, "").trim().match(/^(.+?)(?:\s+or ?(\p{Lu}[^ ]*(?: \p{Lu}[^ ]*)?))?$/u) ?? [];
    return name ? [{ name, short: short ?? null, words: wordsOf(line) }] : [];
  });
}

const listedAs = (printed: string, listed: readonly ListedParty[]) =>
  listed.find(({ short }) => short === printed) ??
  listed.find(({ name }) => plain(name) === plain(printed)) ??
  listed.find(({ words }) => wordsOf(printed).every((word) => words.includes(word))) ??
  // "SDP BiH" is the "SDP" of the list.
  listed.find(({ short }) => short !== null && printed.startsWith(`${short} `));

/** From this share of its words on, a listed name is taken for the stored one. */
const FITS = 0.6;
/** How much of a listed name another name has, from 0 to 1. */
const shareOf = (stored: readonly string[], { name }: ListedParty) => {
  const words = wordsOf(name);
  return words.filter((word) => stored.some((other) => alike(word, other))).length / words.length;
};

/** The sources differ on middle names more than on the first and the last. */
const isNamed = (person: string, printed: string) => sameName(person, printed) || sameName(person.replace(/ .* /, " "), printed);

export interface StoodFor {
  /** As the Factbook prints it: "MORENA". */
  printed: string;
  year: number;
}

/** The party printed after somebody's name in the newest result that has them: "Ana SAMPLE (DF) 55.8%". */
export function stoodFor(person: string, government: unknown): StoodFor | null {
  for (const { year, body } of resultsByYear(government).toSorted((a, b) => b.year - a.year)) {
    for (const [, before, inBrackets] of body.matchAll(/([^();,:%]+)\(([^()]+)\)/g)) {
      const name = before.split(/\s[-–]\s?|\s?[-–]\s/).filter((part) => /\p{Lu}{2}/u.test(part)).at(-1)?.trim();
      const [printed] = inBrackets.trim().split(/,| supported| allied/);
      if (name && !/\d|unopposed/.test(printed) && isNamed(person, name)) return { printed, year };
    }
  }
  return null;
}

/** Whether two sources name one party, two, or cannot be compared. */
function compare(stored: string, printed: string, government: unknown): "same" | "another" | null {
  if (INDEPENDENT.test(printed) || INDEPENDENT.test(stored)) return INDEPENDENT.test(printed) === INDEPENDENT.test(stored) ? "same" : "another";
  const name = wordsOf(stored);
  if (name.includes(printed.toLowerCase()) || plain(stored) === plain(printed)) return "same";
  const listed = partiesIn(government);
  const own = listedAs(printed, listed);
  // An abbreviation nobody spells out says nothing. A name does.
  if (!own) return /\p{Ll}{3}/u.test(printed) ? (shareWord(wordsOf(printed), name) ? "same" : "another") : null;
  if (shareOf(name, own) >= FITS) return "same";
  if (!shareWord(own.words, name)) return "another";
  // "Democratic Party" and "Democratic Rally" share a word. Another party of the list that fits the name is the one meant.
  return listed.some((each) => each !== own && shareOf(name, each) >= FITS) ? "another" : "same";
}

type Row = Pick<LeaderRow, "personName" | "officeType" | "partyName" | "startDate" | "isCurrent">;

const isTop = ({ officeType }: Row) => officeType === "head_of_state" || officeType === "head_of_government";

/** The result a post can rest on: a vote long before the post was taken says nothing of it. */
function resultFor({ personName, startDate }: Row, government: unknown): StoodFor | null {
  const result = stoodFor(personName, government);
  return result && (startDate === null || Number(startDate.toString().slice(0, 4)) <= result.year + 1) ? result : null;
}

function isBelieved(row: Row, government: unknown, today: string): boolean {
  if (row.partyName === null) return true;
  // Of somebody who has left the post, only that nobody takes one for a party already gone.
  if (!row.isCurrent) return row.startDate === null || (ENDED.get(row.partyName) ?? today) >= row.startDate.toString().slice(0, 10);
  const memberships = MEMBERSHIPS[row.personName] ?? [];
  const known = memberships.find(({ party }) => party === row.partyName);
  // Nobody holds a post today for a party that is gone.
  if (known?.partyEnded && known.partyEnded <= today) return false;
  const isCurrent = currentParty(memberships, today) === row.partyName;
  const result = resultFor(row, government);
  const verdict = result && compare(row.partyName, result.printed, government);
  if (verdict === "same") return true;
  // Somebody can be in a party and in the coalition it belongs to: Wikidata then has both.
  if (verdict === "another") return isCurrent && memberships.some(({ party, until }) => until === undefined && party !== row.partyName && compare(party, result!.printed, government) === "same");
  return known === undefined || isCurrent;
}

/** A country's leaders without the parties that cannot be believed. */
export const withBelievedParties = <R extends Row>(rows: readonly R[], government: unknown, today: string): R[] =>
  rows.map((row) => (isTop(row) && !isBelieved(row, government, today) ? { ...row, partyName: null, partyColor: null } : row));

/** "Movement for National Regeneration (MORENA) in the CIA World Factbook’s result of 2024": said where no party is given as somebody's own. */
export function resultInWords(row: Row, government: unknown): string | null {
  const result = resultFor(row, government);
  if (!result) return null;
  if (INDEPENDENT.test(result.printed)) return `Independent in the CIA World Factbook’s result of ${result.year}`;
  const own = listedAs(result.printed, partiesIn(government));
  return `${own ? (own.name.includes(result.printed) ? own.name : `${own.name} (${result.printed})`) : result.printed} in the CIA World Factbook’s result of ${result.year}`;
}
