import { formatPublicDate } from "@/lib/i18n/presentation";

/** "March 1, 2025", "March 2025" or "2025": as much of a date as is known. */
export function writtenDate(date: string): string {
  if (date.length === 4) return date;
  if (date.length === 7) return formatPublicDate(`${date}-01`, { year: "numeric", month: "long" });
  return formatPublicDate(date, "long");
}

/** The same with the word that belongs before it: "by January 2028". */
export const datedWords = ({ date, about }: { date: string; about: string | null }) => [about, writtenDate(date)].filter(Boolean).join(" ");

const MONTH = "(January|February|March|April|May|June|July|August|September|October|November|December)";
/** "14–15 May 1811", "14 and 21 November 2021": two days of one month. */
const DAYS_FIRST = new RegExp(`\\b(\\d{1,2})( ?[-–] ?| and )(\\d{1,2}) ${MONTH} (\\d{3,4})\\b`, "g");
const DAY_FIRST = new RegExp(`\\b(\\d{1,2}) ${MONTH} (\\d{3,4})\\b`, "g");
/** "on 6 August and": no year is given. A movement named after its day keeps its name. */
const DAY_ALONE = new RegExp(`\\b(\\d{1,2}) ${MONTH}\\b(?!-| \\d| (?:[A-Z]|movement|coalition|revolution|uprising|alliance|agreement))`, "g");
/** The Factbook's "25 August 1825 (from Brazil)" with its days as the rest of the site writes them. */
export const daysAsHere = (text: string) =>
  text
    .replace(DAYS_FIRST, (_, first: string, between: string, second: string, month: string, year: string) => `${month} ${first}${between.trim() === "and" ? " and " : "–"}${second}, ${year}`)
    .replace(DAY_FIRST, "$2 $1, $3")
    .replace(DAY_ALONE, "$2 $1");

/** The first of several dates of independence. A semicolon inside brackets ends nothing. */
export function firstClause(text: string): string {
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "(" || text[i] === "[") depth += 1;
    if (text[i] === ")" || text[i] === "]") depth -= 1;
    // A bracket the source never closes would swallow the rest.
    if (text[i] === ";" && (depth === 0 || !/[)\]]/.test(text.slice(i).split(/[([]/)[0]))) return `${text.slice(0, i)}${")".repeat(Math.max(0, depth))}`;
  }
  return `${text}${")".repeat(Math.max(0, depth))}`;
}
