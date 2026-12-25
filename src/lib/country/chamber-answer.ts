import type { Chamber } from "@/components/charts/power/chamber";
import { readChamber } from "@/components/charts/power/chamber";
import { joinWords } from "@/lib/charts";

/** Who controls the legislature, in the words of a page's opening. */
export interface ChamberAnswer {
  headline: string;
  /** How far the leading party is from a majority, chamber by chamber. This is Civica's arithmetic. */
  detail: string;
  /** The leading party's seats in each chamber, for meters under the words. `open` ones cannot be measured against a majority. */
  seats: { id: string; name: string; party: string; held: number; total: number; open?: true }[];
  /** The chambers have different leaders, so a meter must name its own. */
  split: boolean;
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

/** What the record can say about one chamber. */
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

/** Said of seats by party that nobody has signed. They are drawn, and answer nothing. */
export const NO_PUBLISHER = "The record names no publisher for its seats by party.";

export interface Control {
  /** Null where no chamber can answer. Its headline names the chamber where only one of two can. */
  answer: ChamberAnswer | null;
  /** The chambers the answer rests on. */
  shown: Chamber[];
  /** Why the others do not answer, in sentences. */
  why: string | null;
}

/**
 * Who controls a legislature, as every page says it. Only seats by party with
 * a publisher on record make a claim: the rest may be drawn, and the reader is
 * told why nothing rests on them.
 */
export function whoControls(chambers: readonly Chamber[]): Control {
  const problems = new Map(chambers.map((chamber) => [chamber, readChamber(chamber).problem ?? (chamber.unsigned ? NO_PUBLISHER : null)]));
  const shown = chambers.filter((chamber) => problems.get(chamber) === null);
  const hidden = chambers.filter((chamber) => !shown.includes(chamber));
  const reasons = [...new Set(hidden.map((chamber) => problems.get(chamber)!))];
  const why = hidden.length === 0 ? null : reasons.length === 1 && shown.length === 0 ? reasons[0] : hidden.map((chamber) => `${chamber.name}: ${problems.get(chamber)!.replace(/^The /, "the ")}`).join(" ");
  const answer = chamberAnswer(shown);
  return { answer: answer && hidden.length > 0 ? { ...answer, headline: `${answer.headline} in the ${bare(shown[0].name)}` } : answer, shown, why };
}
