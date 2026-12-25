import { stripHtml } from "@/lib/text/clean";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "3000 (all indirectly elected)" as its number and its words. */
export function readFactbookSeats(text: string | null): { total: number; how: string | null } | null {
  const match = /^([\d,]+)(?:\s*\(([^)]+)\))?/.exec(stripHtml(text ?? "").trim());
  return match ? { total: Number(match[1].replaceAll(",", "")), how: match[2] ? capital(match[2].trim()) : null } : null;
}
