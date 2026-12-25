import { chartDateInterval, type ChartDate } from "@/lib/charts/dates";
import { readFactbookDate } from "@/lib/elections/factbook-votes";
import { stripHtml } from "@/lib/text/clean";

/**
 * Who the CIA World Factbook names in a top office, to set beside the name in
 * the officeholder record. The Factbook prints a title, a name with the family
 * name in capitals, and a start: "Prime Minister Navin RAMGOOLAM (since 13
 * November 2024)".
 */
export interface FactbookHead {
  /** Without the title, as printed. */
  name: string;
  since: ChartDate;
}

/** The two fields, each as the Factbook's own text. */
export interface FactbookHeadsText {
  state: string | null;
  government: string | null;
}

/** Up to the last word of a title: names follow it. */
const TITLE = /^.*\b(?:Ministers?|Presidents?|Chancellor|Premier)\b/;

/** Null where the text gives no name with a plain date, or a deputy in place of the head. */
export function readFactbookHead(text: string | null | undefined): FactbookHead | null {
  const plain = stripHtml(text ?? "").replace(/\s+/g, " ").trim();
  const match = /^([^;]*?) \((?:since )?([^()]*\d{4})\)/.exec(plain.replace(/\((?!since|\d)[^()]*\)\s*/g, ""));
  if (!match || /^(?:vice|deputy)\b/i.test(plain)) return null;
  const since = readFactbookDate(match[2]);
  return since === null ? null : { name: match[1].replace(TITLE, "").trim(), since };
}

const LETTERS: Record<string, string> = { ø: "o", đ: "d", ł: "l", ı: "i", ð: "d", þ: "th", ß: "ss", æ: "ae", œ: "oe", ə: "a" };
const wordsOf = (name: string): string[] =>
  name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[øđłıðþßæœə]/g, (letter) => LETTERS[letter]).split(/[^a-z]+/).filter(Boolean);

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}
/** One name written in two ways: "Mohammed" and "Muhammad". Short names must be the same. */
const alike = (a: string, b: string) => {
  const longest = Math.max(a.length, b.length);
  return distance(a, b) <= (longest >= 6 ? 2 : longest >= 4 ? 1 : 0);
};
/** Short words such as "de" and "bin" say nothing where there is a longer one. */
const telling = (words: readonly string[]) => (words.some(({ length }) => length > 3) ? words.filter(({ length }) => length > 3) : words);

/**
 * Whether two sources name one person. The Factbook's family name has to be in
 * the other name; between two people who started on the same day, any shared
 * name is enough, because spellings of one name differ widely.
 */
export function isSamePerson(name: string, head: FactbookHead, start: string | null): boolean {
  const own = wordsOf(name);
  const has = (word: string) => own.some((each) => alike(each, word));
  const capitals = head.name.split(/[^\p{L}]+/u).filter((word) => word.length > 1 && word === word.toUpperCase());
  const [family] = telling(capitals.flatMap(wordsOf));
  if (family && has(family)) return true;
  return (!family || head.since === start) && telling(wordsOf(head.name)).some(has);
}

/** The Factbook names somebody else, who started on the same day as this record or after it. */
export function isSucceeded(name: string, start: string | null, head: FactbookHead | null): boolean {
  if (!head || isSamePerson(name, head, start)) return false;
  return start === null || chartDateInterval(head.since).end > chartDateInterval(start).start;
}
