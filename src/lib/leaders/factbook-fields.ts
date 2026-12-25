import type { ChartDate } from "@/lib/charts/dates";
import { stripHtml } from "@/lib/text/clean";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** "27 February 2027; note - …" as "2027-02-27", "June 2027" as "2027-06", "2027" as 2027. */
export function readFactbookDate(text: string): ChartDate | null {
  const [plain] = text.split(";");
  const match = /^(?:(?:(\d{1,2}) )?([a-z]+) )?(\d{4})$/i.exec(plain.trim());
  if (!match) return null;
  const [, day, month, year] = match;
  if (!month) return Number(year);
  // "Sep" as well as "September".
  const index = month.length < 3 ? -1 : MONTHS.findIndex((name) => name.startsWith(month.toLowerCase()));
  if (index < 0) return null;
  const stem = `${year}-${String(index + 1).padStart(2, "0")}`;
  return day ? `${stem}-${day.padStart(2, "0")}` : stem;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "3000 (all indirectly elected)" as its number and its words. */
export function readFactbookSeats(text: string | null): { total: number; how: string | null } | null {
  const match = /^([\d,]+)(?:\s*\(([^)]+)\))?/.exec(stripHtml(text ?? "").trim());
  return match ? { total: Number(match[1].replaceAll(",", "")), how: match[2] ? capital(match[2].trim()) : null } : null;
}
