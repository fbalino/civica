import { joinWords } from "@/lib/charts/words";
import { splitByElectionDate } from "@/lib/elections/date-status";
import type { QualifiedElection } from "@/lib/db/queries-elections";
import type { Chamber } from "@/components/charts/power/chamber";
import type { FactbookChamber } from "./factbook-government";
import type { FactbookVote, Office } from "./factbook-elections";

type Row = Pick<QualifiedElection, "election" | "audit">;

export interface ElectionLine {
  id: string;
  name: string;
  /** As exact as it is known: "2029-10-28", "2027-04" or "2028". For an estimate only the year. */
  date: string;
  /** The word before the date that belongs to it: "by" or "spring". */
  about: string | null;
  turnout: number | null;
  /** The id of the source that dates it. For an estimate, of the election it was worked out from. */
  source: string | null;
  /** `expected` is the Factbook's word for a vote to come, and `estimate` Civica's sum from the length of a term. */
  state: "held" | "dated" | "expected" | "passed" | "estimate";
  office: Office | null;
  /** How the body is filled when voters do not elect it themselves: "indirect". */
  how: string | null;
  /** Another source's date for the same vote. */
  also: { date: string; about: string | null } | null;
}

/** "2024 Uruguayan presidential election" beside its date: "Presidential election". */
export function electionName({ electionName: name, electionType }: Row["election"], place: string): string {
  const own = (name ?? "").replace(/\((?:estimated)\)/i, "").replace(/^Next /, "").replace(/\b(?:19|20)\d\d\b/g, "").replace(/\s+/g, " ").trim();
  if (/\bpresidential elections?\b/i.test(own)) return "Presidential election";
  const chamber = own.replace(/^The /, "").match(/^(.+?) elections?$/i)?.[1] ?? "";
  // "Uruguayan presidential", "United States Senate": the page already says which country.
  const words = chamber
    .replace(new RegExp(`^(?:${place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}|United States) `, "i"), "")
    .replace(/^\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)? (?=presidential|parliamentary|legislative|general|federal)/u, "");
  const kind = words || electionType || "National";
  return `${kind.charAt(0).toUpperCase()}${kind.slice(1)} election`;
}

const byDate = (a: ElectionLine, b: ElectionLine) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name);
const FACTBOOK = "cia_factbook";

const plainName = (name: string) => name.toLowerCase().replace(/[’']/g, "'").replace(/^the /, "");
/** How the Factbook says a recorded chamber is filled. Null when the two name different bodies. */
const filledAs = (name: string, factbook: readonly FactbookChamber[]) => factbook.find((each) => plainName(each.name) === plainName(name)) ?? null;

function officeOf({ election }: Row, chambers: readonly Chamber[]): Office | null {
  const at = chambers.findIndex(({ id }) => id === election.bodyId);
  if (at >= 0) return at === 0 ? "lower" : "upper";
  if (election.electionType === "presidential" || /\bpresidential election/i.test(election.electionName ?? "")) return "executive";
  const named = chambers.findIndex(({ name }) => (election.electionName ?? "").includes(name));
  return named < 0 ? null : named === 0 ? "lower" : "upper";
}

export interface ElectionContext {
  place: string;
  /** YYYY-MM-DD. */
  today: string;
  /** The chambers on record, the lower one first. */
  chambers?: readonly Chamber[];
  factbookChambers?: readonly FactbookChamber[];
  /** The votes the Factbook dates, behind and ahead. */
  factbookHeld?: readonly FactbookVote[];
  factbookExpected?: readonly FactbookVote[];
  /** The day that edition was archived. */
  edition?: string;
}

export interface CountryElections {
  held: ElectionLine[];
  /** A source dated them, the date is behind, and no result is on record. */
  passed: ElectionLine[];
  /** Still to come, the earliest first. No two are for one office in one year. */
  ahead: ElectionLine[];
}

/** Whether a date is wholly behind today. One known only to its year is taken to stand at the middle of it. */
function isBehind(date: string, today: string): boolean {
  if (date.length === 4) return `${date}-06-30` < today;
  return date < today.slice(0, date.length);
}

/** Dates in order. Within a year, one that names its month comes before one that does not. */
const inTime = (a: ElectionLine, b: ElectionLine) => a.date.slice(0, 4).localeCompare(b.date.slice(0, 4)) || Number(a.date.length === 4) - Number(b.date.length === 4) || byDate(a, b);

/**
 * One country's elections by what is true of them today, from every source
 * that dates them. A published date stands before Civica's estimate for the
 * same office. The Factbook's expectation falls once that office has voted
 * again. A body whose members are all appointed has no election.
 */
export function electionLines(rows: readonly Row[], { place, today, chambers = [], factbookChambers = [], factbookHeld = [], factbookExpected = [], edition = today }: ElectionContext): CountryElections {
  const dated = rows.filter(({ election }) => election.electionDate);
  const line = (row: Row, state: ElectionLine["state"]): ElectionLine => {
    const office = officeOf(row, chambers);
    const at = office === "upper" ? 1 : 0;
    const chamber = office === "lower" || office === "upper" ? filledAs(chambers[at]?.name ?? "", factbookChambers) : null;
    const date = String(row.election.electionDate).slice(0, 10);
    return {
      id: row.election.id,
      name: electionName(row.election, place),
      date: state === "estimate" ? date.slice(0, 4) : date,
      about: null,
      turnout: row.election.turnoutPercent == null ? null : Number(row.election.turnoutPercent),
      source: row.audit.evidence?.sourceId ?? null,
      state,
      office,
      how: chamber?.filled === "by appointment" ? APPOINTED : office === "executive" ? (factbookHeld.concat(factbookExpected).find((vote) => vote.office === "executive")?.how ?? null) : chamber && chamber.direct === 0 && (chamber.filled === "indirectly" || /indirectly/.test(chamber.mix ?? "")) ? "indirect" : null,
      also: null,
    };
  };
  const recorded = dated.filter(({ audit }) => audit.temporalClass === "historical").map((row) => line(row, "held"));
  const later = dated.filter(({ audit }) => audit.temporalClass === "source_dated_upcoming" || audit.temporalClass === "projection_due");
  const split = splitByElectionDate(later, ({ election, audit }) => ({ electionDate: election.electionDate, temporalClass: audit.temporalClass }), today);
  const voted = ({ how }: ElectionLine) => how !== APPOINTED;

  const ofFactbook = ({ office, name, date, about, how }: FactbookVote, state: ElectionLine["state"]): ElectionLine => ({ id: `factbook-${state}-${office}-${date}`, office, name, date, about, how, turnout: null, source: FACTBOOK, state, also: null });
  // Where no other source dates a vote this recent for an office, the Factbook's last one stands.
  const known = (vote: FactbookVote) =>
    vote.office === "executive"
      ? recorded.some(({ office, date }) => ((office === "executive" || office === null) && date.slice(0, 4) >= vote.date.slice(0, 4)) || (!vote.counted && date === vote.date))
      : recorded.some(({ office }) => office === vote.office || office === null);
  const extra = factbookHeld.filter((vote) => vote.date <= today && !known(vote)).map((vote) => ofFactbook(vote, "held"));
  const held = [...recorded, ...extra].sort((a, b) => byDate(b, a));

  const sameOffice = (a: ElectionLine, b: ElectionLine) => a.office === b.office || a.office === null || b.office === null;
  const votedSince = (each: ElectionLine) => recorded.some((past) => sameOffice(past, each) && (past.date >= edition || past.date.slice(0, 4) === each.date.slice(0, 4)));
  const expected = factbookExpected.map((vote) => ofFactbook(vote, "expected")).filter((each) => !votedSince(each));
  // Dates behind the edition itself were already old when it was archived.
  const passed = split.passed.map((row) => line(row, "passed")).filter((each) => voted(each) && !votedSince(each));
  const due = expected.filter((each) => isBehind(each.date, today) && each.date >= edition.slice(0, each.date.length) && !passed.some((row) => sameOffice(row, each) && row.date.slice(0, 4) === each.date.slice(0, 4)));
  const open = expected.filter(({ date }) => !isBehind(date, today));

  const published = split.ahead.filter(({ audit }) => audit.temporalClass !== "projection_due").map((row) => line(row, "dated")).filter(voted);
  const twin = (a: ElectionLine) => open.find((b) => b.office !== null && b.office === a.office && b.date.slice(0, 4) === a.date.slice(0, 4));
  const given = published.map((each) => {
    const other = twin(each);
    return other && !each.date.startsWith(other.date) ? { ...each, also: { date: other.date, about: other.about } } : each;
  });
  const stated = [...given, ...open.filter((each) => !published.some((row) => twin(row) === each))];
  const estimates = split.ahead
    .filter(({ audit }) => audit.temporalClass === "projection_due")
    .filter(({ election }) => String(election.electionDate).slice(0, 10) >= today)
    .map((row) => line(row, "estimate"))
    .filter((each) => voted(each) && ![...stated, ...due].some(({ office }) => office !== null && office === each.office));
  return {
    held,
    passed: [...passed, ...due.map((each) => ({ ...each, state: "passed" as const }))].sort(byDate),
    // One vote per office: the ones after it follow from the length of its term.
    ahead: [...stated, ...estimates].sort(inTime).filter(({ office }, i, all) => office === null || all.findIndex((each) => each.office === office) === i),
  };
}

/** Said of a body nobody votes for. */
export const APPOINTED = "appointed";

/**
 * The votes of the next date on record, the most exactly dated first: several
 * bodies often vote together, and a source may give one the day and another
 * the month.
 */
export function nextElections(ahead: readonly ElectionLine[]): ElectionLine[] {
  const [first] = ahead;
  if (!first) return [];
  return ahead.filter(({ date }) => date === first.date || (first.date.length >= 7 && date.slice(0, 7) === first.date.slice(0, 7))).toSorted((a, b) => b.date.length - a.date.length);
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * "Presidential, Senate and House of Representatives elections". A vote that
 * voters do not cast themselves says so. `inside` a sentence it has no capital
 * of its own, unless it opens with a name.
 */
export function votesInWords(lines: readonly ElectionLine[], inside = false): string {
  const how = [...new Set(lines.map((line) => line.how))].map((each) => ({ how: each, names: [...new Set(lines.filter((line) => line.how === each).map(({ name }) => name))] }));
  how.sort((a, b) => Number(b.names.includes("Presidential election")) - Number(a.names.includes("Presidential election")));
  const said = how.map(({ how: by, names }) => {
    const elections = names.filter((name) => / election$/.test(name)).map((name) => name.replace(/ election$/, "")).sort((a, b) => Number(b === "Presidential") - Number(a === "Presidential"));
    const votes = names.filter((name) => !/ election$/.test(name));
    const own = [...(elections.length > 0 ? [`${joinWords(elections)} election${elections.length > 1 ? "s" : ""}`] : []), ...votes.map(lowerFirst)];
    return `${joinWords(own)}${by ? ` (${by})` : ""}`;
  });
  const all = joinWords(said);
  return inside ? all.replace(/^(?:Presidential|Parliamentary|Legislative|General|National)(?=,| and | elections?\b)/, lowerFirst) : all.charAt(0).toUpperCase() + all.slice(1);
}
