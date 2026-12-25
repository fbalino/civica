import { splitByElectionDate } from "@/lib/elections/date-status";
import type { QualifiedElection } from "@/lib/db/queries-elections";
import { lineOf } from "./factbook-government";

type Row = Pick<QualifiedElection, "election" | "audit">;

export interface ElectionLine {
  id: string;
  name: string;
  /** YYYY-MM-DD. For an estimate only the year means anything. */
  date: string;
  turnout: number | null;
  /** The id of the source that dates it. For an estimate, of the election it was worked out from. */
  source: string | null;
  state: "held" | "dated" | "passed" | "estimate";
}

/** "2024 Uruguayan presidential election" beside its date: "Presidential election". */
export function electionName({ electionName: name, electionType }: Row["election"], place: string): string {
  const own = (name ?? "").replace(/\((?:estimated)\)/i, "").replace(/^Next /, "").replace(/\b(?:19|20)\d\d\b/g, "").replace(/\s+/g, " ").trim();
  const chamber = own.match(/^(.+?) elections?$/i)?.[1] ?? "";
  // "Uruguayan presidential", "United States Senate": the page already says which country.
  const words = chamber
    .replace(new RegExp(`^(?:${place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}|United States) `, "i"), "")
    .replace(/^\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)? (?=presidential|parliamentary|legislative|general|federal)/u, "");
  const kind = words || electionType || "National";
  return `${kind.charAt(0).toUpperCase()}${kind.slice(1)} election`;
}

const byDate = (a: ElectionLine, b: ElectionLine) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name);

/** One country's qualified elections by what is true of them today. */
export function electionLines(rows: readonly Row[], place: string, today: string): { held: ElectionLine[]; passed: ElectionLine[]; ahead: ElectionLine[] } {
  const dated = rows.filter(({ election }) => election.electionDate);
  const later = dated.filter(({ audit }) => audit.temporalClass === "source_dated_upcoming" || audit.temporalClass === "projection_due");
  const line = (row: Row, state: ElectionLine["state"]): ElectionLine => ({
    id: row.election.id,
    name: electionName(row.election, place),
    date: String(row.election.electionDate).slice(0, 10),
    turnout: row.election.turnoutPercent == null ? null : Number(row.election.turnoutPercent),
    source: row.audit.evidence?.sourceId ?? null,
    state,
  });
  const split = splitByElectionDate(later, ({ election, audit }) => ({ electionDate: election.electionDate, temporalClass: audit.temporalClass }), today);
  return {
    held: dated.filter(({ audit }) => audit.temporalClass === "historical").map((row) => line(row, "held")).sort((a, b) => byDate(b, a)),
    passed: split.passed.map((row) => line(row, "passed")).sort(byDate),
    ahead: split.ahead.map((row) => line(row, row.audit.temporalClass === "projection_due" ? "estimate" : "dated")).sort(byDate),
  };
}

/** The elections of the next date on record: several chambers often vote together. */
export function nextElections(ahead: readonly ElectionLine[]): ElectionLine[] {
  const [first] = ahead;
  if (!first) return [];
  // A date somebody gives comes before an estimate for the same year.
  const year = first.date.slice(0, 4);
  const lead = ahead.find(({ state, date }) => state === "dated" && date.startsWith(year)) ?? first;
  return ahead.filter(({ state, date }) => state === lead.state && (state === "estimate" ? date.slice(0, 4) === lead.date.slice(0, 4) : date === lead.date));
}

const EXPECTED = [
  ["Executive branch", "expected date of next election"],
  ["Legislative branch - lower chamber", "expected date of next election"],
  ["Legislative branch", "expected date of next election"],
] as const;

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";

/** The first vote the Factbook still expects, as it prints it. Null once its date is behind `today`. */
export function factbookExpects(government: unknown, today: string): { office: "executive" | "legislature"; when: string } | null {
  for (const [heading, field] of EXPECTED) {
    const text = lineOf(government, heading, field);
    const [when] = text?.match(new RegExp(`^(?:(?:\\d{1,2} )?(?:${MONTHS}) )?(?:20)\\d\\d(?=$|[,;(]| \\()`)) ?? [];
    if (!when) continue;
    const month = MONTHS.split("|").findIndex((name) => when.includes(name)) + 1;
    const day = Number(when.match(/^\d{1,2}(?= )/)?.[0] ?? 31);
    const last = `${when.slice(-4)}-${String(month || 12).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (last >= today) return { office: heading === "Executive branch" ? "executive" : "legislature", when };
  }
  return null;
}
