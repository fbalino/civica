import { assignColors, CHART_CONTEXT, CHART_PARTY, formatChartValue } from "@/lib/charts";
import { absoluteMajorityThreshold } from "@/lib/legislatures/majority";
import { attributeSeats, UNATTRIBUTED_SEAT_LABEL } from "@/lib/legislatures/seat-attribution";

export interface ChamberParty {
  id: string;
  name: string;
  /** Abbreviation, printed beside the seats on small screens. */
  short?: string;
  seats: number;
  /** A sourced party colour. Without one the party takes a palette slot. */
  color?: string;
  /** The source's own remainder, such as "Other": several parties it does not name. */
  remainder?: boolean;
}

export interface Chamber {
  id: string;
  name: string;
  /** Statutory seats. A chamber without a recorded size cannot be drawn. */
  total: number;
  parties: readonly ChamberParty[];
  /** Why the parties cannot be shown. The seats are then drawn without them. */
  withheld?: string;
}

/** One party's block of seats, or the seats no party is reported for. */
export interface Bloc {
  id: string;
  name: string;
  short?: string;
  seats: number;
  kind: "party" | "remainder" | "unattributed";
}

export interface ChamberReading {
  id: string;
  name: string;
  total: number;
  /** Seats needed for an absolute majority. */
  needed: number;
  /** Largest party first, then the remainder, then unattributed seats. Empty when `problem` is set. */
  blocs: Bloc[];
  /** Seats of the largest named party. */
  held: number | null;
  /** Why the seats carry no parties. */
  problem: string | null;
}

export const UNATTRIBUTED_ID = "no-party-reported";

const RANK = { party: 0, remainder: 1, unattributed: 2 } as const;

/**
 * Puts a chamber in drawing order and refuses to draw what cannot be true:
 * party rows that add up to more seats than the chamber has are not scaled
 * down, they are left out and the reader is told.
 */
export function readChamber({ id, name, total, parties, withheld }: Chamber): ChamberReading {
  const needed = absoluteMajorityThreshold(total);
  if (needed === null) throw new RangeError(`${name} needs a whole number of seats, got ${total}`);
  const bare = (problem: string): ChamberReading => ({ id, name, total, needed, blocs: [], held: null, problem });
  if (withheld) return bare(withheld);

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
  if (unattributedSeats > 0) {
    blocs.push({ id: UNATTRIBUTED_ID, name: UNATTRIBUTED_SEAT_LABEL, seats: unattributedSeats, kind: "unattributed" });
  }
  blocs.sort((a, b) => RANK[a.kind] - RANK[b.kind] || b.seats - a.seats);
  return { id, name, total, needed, blocs, held: blocs.find(({ kind }) => kind === "party")?.seats ?? null, problem: null };
}

/**
 * One colour per party across every chamber in the figure. Remainders and
 * parties past the last slot share the context colour, which names nobody.
 */
export function chamberColors(chambers: readonly Chamber[]): (id: string) => string {
  const readings = chambers.map(readChamber);
  const sourced = new Map(chambers.flatMap(({ parties }) => parties.flatMap(({ id, color }) => (color ? [[id, color] as const] : []))));
  const named = readings.flatMap(({ blocs }) => blocs.filter(({ kind, id }) => kind === "party" && !sourced.has(id)).map(({ id }) => id));
  const slots = assignColors(named, { slots: freeSlots(sourced.values()), overflowColor: CHART_CONTEXT });
  return (id) => sourced.get(id) ?? slots.colorOf(id);
}

/** Party colours nobody in the figure already wears. */
export const freeSlots = (worn: Iterable<string | undefined>) => {
  const taken = new Set(worn);
  return CHART_PARTY.filter((slot) => !taken.has(slot));
};

export const seatShare = (seats: number, total: number) => formatChartValue((seats / total) * 100, { digits: 1, unit: "%" });

/** "48 held, 50 needed", or only the second half when nobody is known to hold seats. */
export const majorityLabel = ({ held, needed }: Pick<ChamberReading, "held" | "needed">) =>
  held === null ? `${formatChartValue(needed)} for a majority` : `${formatChartValue(held)} held, ${formatChartValue(needed)} needed`;
