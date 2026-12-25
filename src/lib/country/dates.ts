import { formatPublicDate } from "@/lib/i18n/presentation";

/** "March 1, 2025", "March 2025" or "2025": as much of a date as is known. */
export function writtenDate(date: string): string {
  if (date.length === 4) return date;
  if (date.length === 7) return formatPublicDate(`${date}-01`, { year: "numeric", month: "long" });
  return formatPublicDate(date, "long");
}

/** The same with the word that belongs before it: "by January 2028". */
export const datedWords = ({ date, about }: { date: string; about: string | null }) => [about, writtenDate(date)].filter(Boolean).join(" ");

const DAY_FIRST = /\b(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{3,4})\b/g;
/** The Factbook's "25 August 1825 (from Brazil)" with its days as the rest of the page writes them. */
export const daysAsHere = (text: string) => text.replace(DAY_FIRST, "$2 $1, $3");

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
