import type { ChartDate } from "@/lib/charts/dates";
import { stripHtml } from "@/lib/text/clean";

/**
 * The elections a country is due, as the CIA World Factbook prints them in its
 * structured fields. A date is read only when the text is a plain day, month or
 * year. "By January 2028", "fall 2026" and "NA" are not dates and are left out.
 */
export interface FactbookVote {
  kind: "executive" | "chamber";
  /** "President and vice president", "Senate". */
  office: string;
  /** "Voters", "Indirect vote", or null where the text does not say. */
  voters: string | null;
  /** No more precise than the text: "2027-02-27", "2027-02" or 2027. */
  date: ChartDate;
}

/** The fields this reads, each as the Factbook's own text. */
export interface FactbookVoteText {
  executive: { next: string | null; process: string | null };
  chambers: readonly { next: string | null; seats: string | null; name: string | null }[];
}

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

/** "president: February 2027<br>chancellor: 2029" as its parts. One unnamed date is one part. */
function datedParts(html: string): { office: string | null; text: string }[] {
  return html.split(/<br\s*\/?>/i).flatMap((line) => {
    const text = stripHtml(line).replace(/\s+/g, " ").trim();
    if (!text) return [];
    const named = /^([a-z][a-z ]+):\s*(.+)$/i.exec(text);
    return [named ? { office: named[1].trim(), text: named[2] } : { office: null, text }];
  });
}

/** Who is chosen, from the first words of how they are chosen: "president and vice president directly elected …". */
const CHOSEN = /^((?:deputy |vice )?(?:president|head of government|chancellor|prime minister)(?: and (?:first |deputy |vice )?(?:vice )?president)?)s?\b/i;

function executiveVoters(process: string): string | null {
  const [sentence] = process.split(";");
  const way = /\b(directly|indirectly) elected\b|\belected by\b/i.exec(sentence);
  if (!way) return null;
  if (way[1]?.toLowerCase() !== "directly") return "Indirect vote";
  return /\bin 2 rounds\b/i.test(sentence) ? "Voters, in up to two rounds" : "Voters";
}

const seatsAre = (count: number, what: string) => `${count} ${count === 1 ? "seat" : "seats"} ${what}`;

/** "55 directly elected; 15 appointed" as "Voters; 15 seats by appointment". Null for a chamber nobody is elected to. */
function chamberVoters(seats: string | null): { elected: boolean; voters: string | null } {
  const count = (way: string) => Number(new RegExp(`(\\d+) ${way}`, "i").exec(seats ?? "")?.[1] ?? 0);
  if (!seats) return { elected: true, voters: null };
  if (/\ball appointed\b/i.test(seats)) return { elected: false, voters: null };
  if (/\ball directly elected\b/i.test(seats)) return { elected: true, voters: "Voters" };
  if (/\ball indirectly elected\b/i.test(seats)) return { elected: true, voters: "Indirect vote" };
  const [direct, indirect, appointed] = [count("directly"), count("indirectly"), count("appointed")];
  if (direct + indirect === 0) return { elected: appointed === 0, voters: null };
  const rest = [direct > 0 && indirect > 0 ? seatsAre(indirect, "by indirect vote") : null, appointed > 0 ? seatsAre(appointed, "by appointment") : null].filter(Boolean);
  return { elected: true, voters: [direct > 0 ? "Voters" : "Indirect vote", ...rest].join("; ") };
}

/** "3000 (all indirectly elected)" as its number and its words. */
export function readFactbookSeats(text: string | null): { total: number; how: string | null } | null {
  const match = /^([\d,]+)(?:\s*\(([^)]+)\))?/.exec(stripHtml(text ?? "").trim());
  return match ? { total: Number(match[1].replaceAll(",", "")), how: match[2] ? capital(match[2].trim()) : null } : null;
}

/** Every dated vote in the text of one country. */
export function readFactbookVotes({ executive, chambers }: FactbookVoteText): FactbookVote[] {
  const votes: FactbookVote[] = [];
  const process = stripHtml(executive.process ?? "");
  const chosen = CHOSEN.exec(process)?.[1] ?? null;
  for (const { office, text } of datedParts(executive.next ?? "")) {
    const date = readFactbookDate(text);
    const who = office ?? chosen;
    // Under a hereditary head of state the field dates the legislative election again.
    if (date === null || who === null) continue;
    votes.push({ kind: "executive", office: capital(who.toLowerCase()), voters: office && !process.toLowerCase().startsWith(office.toLowerCase()) ? null : executiveVoters(process), date });
  }
  const listed = chambers.filter(({ next }) => next);
  for (const { next, seats, name } of listed) {
    const date = readFactbookDate(stripHtml(next ?? ""));
    const { elected, voters } = chamberVoters(seats);
    if (date === null || !elected) continue;
    const english = stripHtml(name ?? "").replace(/\s*\(.*$/, "").trim();
    votes.push({ kind: "chamber", office: english || (listed.length > 1 ? "Chamber" : "Parliament"), voters, date });
  }
  return votes;
}
