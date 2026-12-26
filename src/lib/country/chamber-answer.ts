import type { Chamber, ChamberReading, ChamberVote } from "@/components/charts/power/chamber";
import { readChamber } from "@/components/charts/power/chamber";
import { joinWords } from "@/lib/charts";
import { absoluteMajorityThreshold } from "@/lib/legislatures/majority";
import { forEitherChamber } from "./chambers";
import { writtenDate } from "./dates";

/** Who controls the legislature, in the words of a page's opening. */
export interface ChamberAnswer {
  headline: string;
  /** How far the leading party is from a majority, chamber by chamber. This is Civica's arithmetic. */
  detail: string;
  /** The leading party's seats in each chamber, for meters under the words. `open` ones cannot be measured against a majority. */
  seats: { id: string; name: string; party: string; held: number; total: number; open?: true }[];
  /** The chambers have different leaders, so a meter names its party. One party in all of them leaves the chamber to name. */
  split: boolean;
  /** The seats were won in a vote: nothing is said of who holds them today. */
  past?: true;
}

const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const inWords = (count: number) => NUMBERS[count] ?? count.toLocaleString("en-US");
/** "Liberal Democrats lead", "the party and its allies have a majority". */
const MANY = /(?:allies|members|Democrats|Republicans|Greens|Conservatives|Socialists|Moderates|Patriots|parties|states)$/i;
/** "Alliance of Independent Social Democrats" is one alliance, whatever it ends with, until its allies are named too. */
const ONE = /^(?:Alliance|Party|Union|Movement|Coalition|Front|League|Bloc|List|Group) (?:of|for)\b(?!.* allies$)/i;
const areMany = (party: string) => MANY.test(party) && !ONE.test(party);
export const leads = (party: string) => (areMany(party) ? "lead" : "leads");
export const has = (party: string) => (areMany(party) ? "have" : "has");
/**
 * A list of three or more names is a coalition written out: a headline names
 * the first and leaves the rest to the list under the chamber. Two names with
 * a dash can be one party, as Burundi's CNDD-FDD is, and stay whole.
 */
function spoken(party: string): string {
  const partners = party.split(" - ");
  return partners.length < 3 ? party : `${partners[0].replace(/^Coalition /, "").replace(/ \([^)]*\)$/, "")} and its allies`;
}
const sentence = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;

/** What the record can say about one chamber as it is. */
interface Read {
  id: string;
  name: string;
  total: number;
  needed: number;
  parties: { id: string; name: string; seats: number }[];
  leader: { id: string; name: string; seats: number } | null;
  /** Seats without a party that could still give somebody a majority: then nobody is short of one. Zero when they change nothing. */
  unreported: number;
}

function read(chamber: Chamber): Read & { problem: string | null } {
  const { blocs, held, needed, problem, total } = readChamber(chamber);
  // Appointees are no party, whatever the record calls them.
  const parties = chamber.noMajority ? [] : blocs.filter(({ kind }) => kind === "party");
  // Two parties level at the top: nobody leads.
  const leader = parties[0] && parties[0].seats !== parties[1]?.seats ? parties[0] : null;
  const missing = blocs.find(({ kind }) => kind === "unattributed")?.seats ?? 0;
  const decisive = held !== null && held < needed && held + missing >= needed;
  return { id: chamber.id, name: chamber.name, total, needed, problem, leader, parties, unreported: decisive ? missing : 0 };
}

const count = (seats: number) => seats.toLocaleString("en-US");
const bare = (name: string) => name.replace(/^the /i, "");

/** "a majority", "two seats short of a majority", or the seats alone where the unreported ones could close the gap. */
function standing({ needed, total, unreported }: Read, held: number): string {
  if (held >= needed) return "a majority";
  if (unreported > 0) return `${count(held)} of ${count(total)} seats, with no party on record for ${count(unreported)}`;
  const short = needed - held;
  return `${inWords(short)} ${short === 1 ? "seat" : "seats"} short of a majority`;
}

const most = (party: string) => `${areMany(party) ? "hold" : "holds"} the most seats on record`;

/**
 * Two leaders whose names do not match may still be one party that the sources
 * write in two ways, so this never says that they differ. It says who has a
 * majority and where, which is true either way.
 */
function splitHeadline(chambers: readonly Read[]): string {
  const won = chambers.flatMap(({ name, needed, leader }) => (leader && leader.seats >= needed ? [{ party: spoken(leader.name), chamber: `the ${bare(name)}` }] : []));
  if (won.length === 0) {
    const where = chambers.length === 2 ? "either" : "any";
    return chambers.some(({ unreported }) => unreported > 0) ? `No majority is on record in ${where} chamber` : `No party has a majority in ${where} chamber`;
  }
  const [first, ...rest] = won;
  return joinWords([`${first.party} ${has(first.party)} a majority in ${first.chamber}`, ...rest.map(({ party, chamber }) => `${party} in ${chamber}`)]);
}

/** Null when any chamber's parties cannot be shown: `whoControls` answers for the rest. */
export function chamberAnswer(chambers: readonly Chamber[]): ChamberAnswer | null {
  if (chambers.length === 0) return null;
  const all = chambers.map(read);
  if (all.some(({ problem }) => problem !== null)) return null;
  if (all.every(({ parties }) => parties.length === 0)) {
    // An appointed council, or one of independents: the source names groups, and no party among them.
    const groups = chambers.flatMap(({ name, total, parties }) => parties.filter(({ seats }) => seats > 0).map((group) => `${group.name}: ${count(group.seats)} of ${count(total)} seats${chambers.length > 1 ? ` in the ${name}` : ""}`));
    return { headline: "No party on record", detail: sentence(groups.join("; ")), seats: [], split: false };
  }
  const several = all.length > 1;
  const seats = all.flatMap(({ id, name, total, leader: own, unreported }) => (own ? [{ id, name, party: own.name, held: own.seats, total, ...(unreported > 0 ? { open: true as const } : null) }] : []));
  const leader = all[0].leader;
  if (leader && all.every((chamber) => chamber.leader?.id === leader.id)) {
    const party = spoken(leader.name);
    const everywhere = all.every(({ leader: own, needed }) => own!.seats >= needed);
    const parts = all.map((chamber) => `${standing(chamber, chamber.leader!.seats)}${several ? ` in the ${chamber.name}` : ""}`);
    return {
      headline: `${party} ${everywhere ? `${has(party)} a majority` : all.some(({ unreported }) => unreported > 0) ? most(party) : leads(party)}`,
      detail: several && everywhere ? sentence(`a majority in ${all.length === 2 ? "both chambers" : "every chamber"}`) : sentence(parts.join("; ")),
      seats,
      split: false,
    };
  }
  const inChamber = (chamber: Read): string => {
    const { leader: own, needed, parties, unreported } = chamber;
    if (!own) return parties.length === 0 ? "no party on record" : `the largest parties are level${unreported > 0 ? `, with no party on record for ${count(unreported)} of ${count(chamber.total)} seats` : ""}`;
    if (own.seats >= needed) return `${own.name} ${has(own.name)} a majority`;
    return `${own.name} ${unreported > 0 ? most(own.name) : leads(own.name)}, ${standing(chamber, own.seats)}`;
  };
  return {
    headline: several ? splitHeadline(all) : all[0].unreported > 0 ? "No majority is on record" : "No party leads",
    detail: sentence(all.map((chamber) => `${several ? `${chamber.name}: ` : ""}${inChamber(chamber)}`).join("; ")),
    seats: several ? seats : [],
    split: several,
  };
}

/** "A majority is 41 of all 80 seats, the 24 vacant ones included", with the source's words for the empty ones. */
function vacancy(chamber: Chamber): string | null {
  const { blocs, needed, total } = readChamber(chamber);
  const seats = blocs.find(({ kind }) => kind === "vacant")?.seats;
  if (!seats || !chamber.vacant) return null;
  const { words, majority } = chamber.vacant;
  return `A majority is ${count(needed)} of all ${count(total)} seats, the ${count(seats)} vacant ones included. The CIA World Factbook${majority === needed ? " gives the same number, and says" : ""}: \u201c${words}\u201d.`;
}

/** Members outside every party, where they are at least as many as those of the largest one. */
const independents = ({ blocs, held }: Pick<ChamberReading, "blocs" | "held">) => blocs.find(({ kind, name, seats }) => kind === "remainder" && /^independents?\b/i.test(name) && held !== null && seats >= held)?.seats ?? null;

/** The result of one chamber's last vote on record, in the parts of a sentence. */
interface Won {
  id: string;
  name: string;
  covers: ChamberVote["covers"];
  /** "October 2022". */
  month: string;
  /** Null where the largest parties are level or none is named. */
  leader: { id: string; name: string; seats: number } | null;
  named: boolean;
  seats: number;
  total: number;
  isMajority: boolean;
  /** As many independents won a seat, or more. */
  amongParties: boolean;
  newer: ChamberVote["newer"];
}

function readWon(chamber: Chamber, won: ChamberVote): Won {
  const reading = readChamber(chamber);
  const { blocs, total: seats } = reading;
  const parties = blocs.filter(({ kind }) => kind === "party");
  const leader = parties[0] && parties[0].seats !== parties[1]?.seats ? parties[0] : null;
  // Of a part of the chamber a majority says nothing, whoever won it.
  const needed = won.covers === "part" ? null : absoluteMajorityThreshold(chamber.total);
  return { id: chamber.id, name: chamber.name, covers: won.covers, month: writtenDate(won.votedOn.slice(0, 7)), leader, named: parties.length > 0, seats, total: chamber.total, isMajority: leader !== null && needed !== null && leader.seats >= needed, amongParties: independents(reading) !== null, newer: won.newer };
}

/** "won the most seats voted on" and "in July 2025"; "had a majority" and "after the vote of November 2024". */
const claimOf = ({ covers, isMajority, amongParties }: Pick<Won, "covers" | "isMajority" | "amongParties">) => `${covers === "after" ? "had" : "won"} ${isMajority ? "a majority" : `the most seats${covers === "part" ? " voted on" : ""}${amongParties ? " of any party" : ""}`}`;
const whenOf = ({ covers, month }: Pick<Won, "covers" | "month">) => `${covers === "after" ? "after the vote of" : "in"} ${month}`;
const wonSeats = ({ leader, seats, total, covers }: Won) => {
  if (seats === total) return `${count(leader!.seats)} of ${count(total)} seats`;
  return `${count(leader!.seats)} of ${covers === "part" ? count(seats) : `the ${count(seats)} seats in the result`}, in a chamber ${seats > total ? "recorded with" : "of"} ${count(total)}`;
};

/** One chamber's result as a whole sentence without its full stop. */
function wonInWords(won: Won): string {
  if (!won.leader) return won.named ? `the largest parties ${won.covers === "after" ? "had" : "won"} as many seats ${whenOf(won)}` : `the result of ${won.month} names no party`;
  return `${won.leader.name} ${claimOf(won)} ${whenOf(won)}: ${wonSeats(won)}`;
}

/** What is not on record about who holds the seats today. */
function sinceThen(results: readonly Won[]): string {
  const said = new Set(results.flatMap(({ newer }) => (newer ? [`${newer.held ? "The vote of" : "The vote due in"} ${writtenDate(newer.date.slice(0, 7))} has no result on record.`] : [])));
  if (results.some(({ covers }) => covers === "part")) said.add("Who holds the other seats is not on record.");
  if (said.size === 0) said.add("Civica holds no newer count.");
  return [...said].join(" ");
}

/** Who won the last vote on record, where nobody's seats of today are. `named` says which chamber even of one. */
function wonAnswer(results: readonly Won[], named: boolean): ChamberAnswer | null {
  if (results.length === 0) return null;
  const leaders = results.flatMap(({ id, name, covers, leader, seats }) => (leader ? [{ id, name: covers === "part" ? `${name}, seats voted on` : name, party: leader.name, held: leader.seats, total: seats, open: true as const }] : []));
  const [first] = results;
  const { leader } = first;
  const since = sinceThen(results);
  if (!leader) return { headline: first.named ? `No party won the most seats ${whenOf(first)}` : "No party on record", detail: `${sentence(results.map((each) => (results.length > 1 || named ? `${each.name}: ` : "") + wonInWords(each)).join("; "))} ${since}`, seats: [], split: false, past: true };
  const party = spoken(leader.name);
  // One vote for both chambers, won by one party in one way, is one finding.
  const covers = results.some((each) => each.covers === "after") && results.every((each) => each.covers !== "part") ? ("after" as const) : first.covers;
  const alike = results.length > 1 && results.every((each) => each.leader?.id === leader.id && each.isMajority === first.isMajority && each.month === first.month && (each.covers === first.covers || covers === "after"));
  const where = alike ? (results.length === 2 ? " in both chambers" : " in every chamber") : results.length > 1 || named ? ` in the ${bare(first.name)}` : "";
  const headline = `${party} ${claimOf({ ...first, covers: alike ? covers : first.covers })}${where} ${whenOf({ ...first, covers: alike ? covers : first.covers })}`;
  const detail = alike
    ? sentence(results.map((each) => `${each.name}: ${wonSeats(each)}`).join("; "))
    : [sentence(wonSeats(first)), ...results.slice(1).map((each) => `${each.name}: ${wonInWords(each)}.`)].join(" ");
  return { headline, detail: `${detail} ${since}`, seats: leaders, split: new Set(leaders.map((each) => each.party)).size > 1, past: true };
}

export interface Control {
  /** Null where no chamber can answer. Its headline names the chamber where only one of two can. */
  answer: ChamberAnswer | null;
  /** The chambers the answer rests on. */
  shown: Chamber[];
  /** Why the others do not answer, in sentences. */
  why: string | null;
  /** What a reader has to know of the seats the answer counts: the vacant ones, and those outside every party. */
  remarks: string | null;
  /** What was won in the chambers that hold a result beside one that answers for today. */
  won: string[];
}

/**
 * Who controls a legislature, as every page says it. Only seats held today
 * make a claim about today. Where none are on record, the last vote with a
 * result answers, in the past tense and with its date; a chamber beside one
 * that can answer says what was won there and why that is no answer.
 */
export function whoControls(chambers: readonly Chamber[]): Control {
  const problems = new Map(chambers.map((chamber) => [chamber, readChamber(chamber).problem]));
  const results = chambers.flatMap((chamber) => (chamber.won && problems.get(chamber) === null ? [{ chamber, won: readWon(chamber, chamber.won) }] : []));
  const today = chambers.filter((chamber) => problems.get(chamber) === null && !chamber.won);
  const shown = today.length > 0 ? today : results.map(({ chamber }) => chamber);
  const hidden = chambers.filter((chamber) => !shown.includes(chamber));
  const told = (chamber: Chamber): string => {
    const won = results.find((result) => result.chamber === chamber)?.won;
    return `${chamber.name}: ${won ? `${wonInWords(won)}. ${sinceThen([won])}` : problems.get(chamber)!.replace(/^The /, "the ").replace(/^This /, "this ")}`;
  };
  const reasons = [...new Set(hidden.map((chamber) => problems.get(chamber)))];
  const why = hidden.length === 0 ? null : shown.length === 0 && reasons.length === 1 ? (hidden.length > 1 ? forEitherChamber(reasons[0]!) : reasons[0]!) : hidden.map(told).join(" ");
  if (today.length === 0) return { answer: wonAnswer(results.map(({ won }) => won), hidden.length > 0), shown, why, remarks: null, won: [] };
  const answer = chamberAnswer(today);
  const outside = today.flatMap((chamber) => {
    const seats = independents(readChamber(chamber));
    return seats === null ? [] : [`Independents hold ${count(seats)} seats${chambers.length > 1 ? ` in the ${bare(chamber.name)}` : ""}.`];
  });
  return {
    answer: answer && hidden.length > 0 ? { ...answer, headline: `${answer.headline} in the ${bare(today[0].name)}` } : answer,
    shown,
    why,
    remarks: [...outside, ...today.flatMap((chamber) => vacancy(chamber) ?? [])].join(" ") || null,
    won: hidden.filter(({ won }) => won).map(told),
  };
}
