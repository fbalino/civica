import { CHART_CONTEXT, CHART_NEUTRAL, formatChartDate, formatChartValue, partySlotsBeside } from "@/lib/charts";
import type { VacantSeats } from "@/lib/legislatures/composition";
import { absoluteMajorityThreshold } from "@/lib/legislatures/majority";
import { attributeSeats, UNATTRIBUTED_SEAT_LABEL } from "@/lib/legislatures/seat-attribution";

export interface ChamberParty {
  id: string;
  name: string;
  /** Abbreviation, printed beside the seats on small screens. */
  short?: string;
  seats: number;
  /** A sourced party color. Without one the party takes a palette slot. */
  color?: string;
  /** The source's own remainder, such as "Other": several parties it does not name. */
  remainder?: boolean;
}

/** The vote behind seats that were won, where who holds the chamber now is not on record. */
export interface ChamberVote {
  /** The day of the vote. */
  votedOn: string;
  /** `whole`: it filled the whole chamber. `part`: only these seats. `after`: a part, and the source gives the whole chamber as it then stood. */
  covers: "whole" | "part" | "after";
  /** A later vote whose result is not on record. */
  newer: { date: string; held: boolean } | null;
}

export interface Chamber {
  id: string;
  name: string;
  /** Statutory seats. A chamber without a recorded size cannot be drawn. */
  total: number;
  parties: readonly ChamberParty[];
  /** Why the parties cannot be shown. The seats are then drawn without them. */
  withheld?: string;
  /** Nobody can win it, as with a council whose members are all appointed: no majority is marked. */
  noMajority?: boolean;
  /** The parties won their seats in this vote. The seats won are drawn, no majority is marked, and nobody is said to hold them today. */
  won?: ChamberVote;
  /** Seats the source says are vacant: the ones without a party, or as many of them as it counts. */
  vacant?: VacantSeats;
}

/** One party's block of seats, the seats no party is reported for, or the ones nobody holds. */
export interface Bloc {
  id: string;
  name: string;
  short?: string;
  seats: number;
  kind: "party" | "remainder" | "unattributed" | "vacant";
}

export interface ChamberReading {
  id: string;
  name: string;
  /** The seats drawn: of the chamber, or of the vote. */
  total: number;
  /** Seats needed for an absolute majority of all of them, vacant ones included. */
  needed: number;
  /** Largest party first, then the remainder, then unattributed seats. Empty when `problem` is set. */
  blocs: Bloc[];
  /** Seats of the largest named party. */
  held: number | null;
  /** Whether the record can say how far the largest party is from a majority. Seats without a party could make up the difference. */
  measured: boolean;
  /** Why the seats carry no parties. */
  problem: string | null;
  noMajority?: boolean;
}

export const UNATTRIBUTED_ID = "no-party-reported";
export const VACANT_ID = "vacant";

const RANK = { party: 0, remainder: 1, unattributed: 2, vacant: 3 } as const;
/** Whether somebody sits there: any other seat is drawn open. */
export const isFilled = ({ kind }: Pick<Bloc, "kind">) => kind === "party" || kind === "remainder";

/** "Senate, seats voted on in July 2025": the name of a chamber whose seats are the result of a vote. */
export const wonName = (name: string, { votedOn, covers }: ChamberVote) =>
  `${name}, ${covers === "after" ? "after the vote of" : covers === "part" ? "seats voted on in" : "seats won in"} ${formatChartDate(votedOn.slice(0, 7))}`;

/**
 * Puts a chamber in drawing order and refuses to draw what cannot be true:
 * party rows that add up to more seats than the chamber has are not scaled
 * down, they are left out and the reader is told.
 */
export function readChamber(chamber: Chamber): ChamberReading {
  const { id, parties, withheld, won, vacant } = chamber;
  // The figure of a vote is as large as the seats it filled.
  const total = won ? parties.reduce((sum, { seats }) => sum + seats, 0) : chamber.total;
  const name = won ? wonName(chamber.name, won) : chamber.name;
  const noMajority = chamber.noMajority || won !== undefined || undefined;
  const needed = absoluteMajorityThreshold(total);
  if (needed === null) throw new RangeError(`${name} needs a whole number of seats, got ${total}`);
  const bare = (problem: string): ChamberReading => ({ id, name, total, needed, blocs: [], held: null, measured: false, problem, noMajority });
  if (withheld && !won) return bare(withheld);

  const blocs: Bloc[] = parties
    .filter(({ seats }) => seats > 0)
    .map(({ id: party, name: label, short, seats, remainder }) => ({ id: party, name: label, short, seats, kind: remainder ? "remainder" : "party" }));
  if (blocs.length === 0) return bare("The source reports no parties for this chamber.");
  const { excessPartySeats, reportedPartySeats, unattributedSeats } = attributeSeats(total, blocs.map((bloc) => ({ ...bloc, color: "" })));
  if (excessPartySeats > 0) {
    return bare(
      `The source lists ${formatChartValue(reportedPartySeats)} party seats for a chamber of ${formatChartValue(total)}, so no party is drawn.`,
    );
  }
  const vacantSeats = vacant ? Math.min(unattributedSeats, vacant.seats ?? unattributedSeats) : 0;
  const unreported = unattributedSeats - vacantSeats;
  if (unreported > 0) blocs.push({ id: UNATTRIBUTED_ID, name: UNATTRIBUTED_SEAT_LABEL, seats: unreported, kind: "unattributed" });
  if (vacantSeats > 0) blocs.push({ id: VACANT_ID, name: "Vacant", seats: vacantSeats, kind: "vacant" });
  blocs.sort((a, b) => RANK[a.kind] - RANK[b.kind] || b.seats - a.seats);
  const held = blocs.find(({ kind }) => kind === "party")?.seats ?? null;
  const measured = !noMajority && held !== null && (held >= needed || held + unreported < needed);
  return { id, name, total, needed, blocs, held, measured, problem: null, noMajority };
}

/**
 * One color per party across every chamber in the figure. The slots go first to
 * the parties with the largest share of any chamber: a second chamber is small,
 * and by seats alone its largest party could be left without one. Parties a
 * chamber counts together need none there. Past the last slot a party takes one
 * that nobody named beside it has, since each chamber has a key of its own, and
 * the dark neutral where none is left. The source's own remainder never shares it.
 */
export function chamberColors(chambers: readonly Chamber[]): (id: string) => string {
  const sourced = new Map(chambers.flatMap(({ parties }) => parties.flatMap(({ id, color }) => (color ? [[id, color] as const] : []))));
  const slots = partySlotsBeside(sourced.values());
  const shares = new Map<string, number>();
  const named = chambers.map((chamber) => {
    const reading = readChamber(chamber);
    const small = smallParties(reading);
    const own = reading.blocs.filter(({ kind, id }) => kind === "party" && !small.has(id));
    for (const { id, seats } of own) if (!sourced.has(id)) shares.set(id, Math.max(shares.get(id) ?? 0, seats / reading.total));
    return new Set(own.map(({ id }) => id));
  });
  const worn = new Map<string, string>();
  for (const [id] of [...shares].sort((a, b) => b[1] - a[1])) {
    const beside = new Set(named.filter((own) => own.has(id)).flatMap((own) => [...own].map((other) => worn.get(other))));
    const unused = slots.find((slot) => ![...worn.values()].includes(slot));
    worn.set(id, unused ?? slots.find((slot) => !beside.has(slot)) ?? CHART_NEUTRAL);
  }
  return (id) => sourced.get(id) ?? worn.get(id) ?? CHART_NEUTRAL;
}

/** Stands for every seat of a chamber whose parties cannot be shown. */
export const NOT_SHOWN: Pick<Bloc, "id" | "name" | "kind"> = { id: "no-party-shown", name: "Parties not shown", kind: "unattributed" };

export interface DrawnBloc extends Bloc {
  /** Seats before this bloc, in drawing order. */
  from: number;
}

/** The blocs to draw, with one open block when the parties cannot be shown. */
export function drawnBlocs({ blocs, problem, total }: ChamberReading): DrawnBloc[] {
  let from = 0;
  return (problem ? [{ ...NOT_SHOWN, seats: total }] : blocs).map((bloc) => {
    const drawn = { ...bloc, from };
    from += bloc.seats;
    return drawn;
  });
}

/**
 * The color of a bloc in every drawing of these chambers. Undefined for a seat
 * nobody holds or no party is reported for. The parties a chamber's list counts
 * together share the neutral.
 */
export function seatColors(chambers: readonly Chamber[]): (bloc: Pick<Bloc, "id" | "kind">, reading?: ChamberReading) => string | undefined {
  const colors = chamberColors(chambers);
  const small = new Map(chambers.map((chamber) => [chamber.id, smallParties(readChamber(chamber))]));
  return (bloc, reading) =>
    !isFilled(bloc) ? undefined : bloc.kind === "remainder" ? CHART_CONTEXT : reading && small.get(reading.id)?.has(bloc.id) ? CHART_NEUTRAL : colors(bloc.id);
}

/** Parties a chamber's list names, each on a line of its own. */
const NAMED = 8;

/**
 * The parties a chamber's list counts together: the smallest, once there are
 * more than it can name. Only their seats decide, never the color they got,
 * and parties with as many seats stay on one side of the line.
 */
export function smallParties({ blocs }: Pick<ChamberReading, "blocs">): ReadonlySet<string> {
  const parties = blocs.filter(({ kind }) => kind === "party");
  if (parties.length <= NAMED) return new Set();
  const small = parties.filter(({ seats }) => seats <= parties[NAMED].seats);
  // A line for one party takes as much room as its name, and where all are level none is smaller than another.
  return new Set(small.length > 1 && small.length < parties.length ? small.map(({ id }) => id) : []);
}

export const seatShare = (seats: number, total: number) => formatChartValue((seats / total) * 100, { digits: 1, unit: "%" });

/** "48 held, 50 needed", or only the second half when nobody can be measured against it. */
export const majorityLabel = ({ held, needed, measured }: Pick<ChamberReading, "held" | "needed" | "measured">) =>
  held === null || !measured ? `${formatChartValue(needed)} for a majority` : `${formatChartValue(held)} held, ${formatChartValue(needed)} needed`;
