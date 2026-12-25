import type { Chamber } from "@/components/charts/power/chamber";
import { readChamber } from "@/components/charts/power/chamber";

/** Who controls the legislature, in the words of a page's opening. */
export interface ChamberAnswer {
  headline: string;
  /** How far the leading party is from a majority, chamber by chamber. This is Civica's arithmetic. */
  detail: string;
  /** The leading party's seats in each chamber, for meters under the words. */
  seats: { id: string; name: string; party: string; held: number; total: number }[];
  /** The chambers have different leaders, so a meter must name its own. */
  split: boolean;
}

const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const inWords = (count: number) => NUMBERS[count] ?? count.toLocaleString("en-US");
/** "Liberal Democrats lead", "the party and its allies have a majority". */
const MANY = /(?:allies|members|Democrats|Republicans|Greens|Conservatives|Socialists|Moderates|Patriots|parties|states)$/i;
/** "Alliance of Independent Social Democrats" is one alliance, whatever it ends with. */
const ONE = /^(?:Alliance|Party|Union|Movement|Coalition|Front|League|Bloc|List|Group) (?:of|for)\b/i;
const areMany = (party: string) => MANY.test(party) && !ONE.test(party);
export const leads = (party: string) => (areMany(party) ? "lead" : "leads");
const has = (party: string) => (areMany(party) ? "have" : "has");
const sentence = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;

function standing(held: number, needed: number): string {
  if (held >= needed) return "a majority";
  const short = needed - held;
  return `${inWords(short)} ${short === 1 ? "seat" : "seats"} short of a majority`;
}

/**
 * Null when any chamber's parties cannot be shown: half an answer would read
 * as the whole one.
 */
export function chamberAnswer(chambers: readonly Chamber[]): ChamberAnswer | null {
  if (chambers.length === 0) return null;
  const read = chambers.map((chamber) => {
    const { blocs, needed, problem, total } = readChamber(chamber);
    const parties = blocs.filter(({ kind }) => kind === "party");
    // Two parties level at the top: nobody leads.
    const leader = parties[0] && parties[0].seats !== parties[1]?.seats ? parties[0] : null;
    return { id: chamber.id, name: chamber.name, total, needed, problem, leader, parties };
  });
  if (read.some(({ problem }) => problem !== null)) return null;
  if (read.every(({ parties }) => parties.length === 0)) {
    // An appointed council, or one of independents: the source names groups, and no party among them.
    const groups = chambers.flatMap(({ name, total, parties }) => parties.filter(({ seats }) => seats > 0).map((group) => `${group.name}: ${group.seats.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} seats${chambers.length > 1 ? ` in the ${name}` : ""}`));
    return { headline: "No party on record", detail: sentence(groups.join("; ")), seats: [], split: false };
  }
  const several = read.length > 1;
  const seats = read.flatMap(({ id, name, total, leader: own }) => (own ? [{ id, name, party: own.name, held: own.seats, total }] : []));
  const [first] = read;
  const leader = first.leader;
  if (leader && read.every((chamber) => chamber.leader?.id === leader.id)) {
    const everywhere = read.every(({ leader: own, needed }) => own!.seats >= needed);
    const same = new Set(read.map(({ leader: own, needed }) => own!.seats - needed)).size === 1 || everywhere;
    const parts = read.map(({ name, leader: own, needed }) => `${standing(own!.seats, needed)}${several ? ` in the ${name}` : ""}`);
    return {
      headline: `${leader.name} ${everywhere ? `${has(leader.name)} a majority` : leads(leader.name)}`,
      detail: several && same && everywhere ? sentence(`a majority in ${read.length === 2 ? "both chambers" : "every chamber"}`) : sentence(parts.join("; ")),
      seats,
      split: false,
    };
  }
  return {
    headline: !several ? "No party leads" : seats.length === read.length ? "A different party leads each chamber" : "No party leads every chamber",
    detail: sentence(
      read
        .map(({ name, leader: own, needed, parties }) => `${several ? `${name}: ` : ""}${own ? `${own.name} ${own.seats >= needed ? `${has(own.name)} a majority` : `${leads(own.name)}, ${standing(own.seats, needed)}`}` : parties.length === 0 ? "no party on record" : "the largest parties are level"}`)
        .join("; "),
    ),
    seats: several ? seats : [],
    split: several,
  };
}
