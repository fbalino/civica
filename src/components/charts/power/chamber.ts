import { assignColors, CHART_NEUTRAL, formatChartValue, partySlotsBeside } from "@/lib/charts";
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
  /** No source stands behind the seats by party, and some may be delegations or appointees: they are drawn, and nobody is measured against the majority. */
  unsigned?: boolean;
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
  /** Whether the record can say how far the largest party is from a majority. Seats without a party could make up the difference. */
  measured: boolean;
  /** Why the seats carry no parties. */
  problem: string | null;
  noMajority?: boolean;
}

export const UNATTRIBUTED_ID = "no-party-reported";

const RANK = { party: 0, remainder: 1, unattributed: 2 } as const;

/**
 * Puts a chamber in drawing order and refuses to draw what cannot be true:
 * party rows that add up to more seats than the chamber has are not scaled
 * down, they are left out and the reader is told.
 */
export function readChamber({ id, name, total, parties, withheld, noMajority, unsigned = false }: Chamber): ChamberReading {
  const needed = absoluteMajorityThreshold(total);
  if (needed === null) throw new RangeError(`${name} needs a whole number of seats, got ${total}`);
  const bare = (problem: string): ChamberReading => ({ id, name, total, needed, blocs: [], held: null, measured: false, problem, noMajority });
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
  const held = blocs.find(({ kind }) => kind === "party")?.seats ?? null;
  const measured = !unsigned && !noMajority && held !== null && (held >= needed || held + unattributedSeats < needed);
  return { id, name, total, needed, blocs, held, measured, problem: null, noMajority };
}

/**
 * One color per party across every chamber in the figure. The slots go first to
 * the parties with the largest share of any chamber: a second chamber is small,
 * and by seats alone its largest party could be left without one. A named party
 * past the last slot takes the dark neutral, which it never shares with the
 * source's own remainder.
 */
export function chamberColors(chambers: readonly Chamber[]): (id: string) => string {
  const sourced = new Map(chambers.flatMap(({ parties }) => parties.flatMap(({ id, color }) => (color ? [[id, color] as const] : []))));
  const shares = new Map<string, number>();
  for (const { blocs, total } of chambers.map(readChamber)) {
    for (const { kind, id, seats } of blocs) {
      if (kind === "party" && !sourced.has(id)) shares.set(id, Math.max(shares.get(id) ?? 0, seats / total));
    }
  }
  const named = [...shares].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const slots = assignColors(named, { slots: partySlotsBeside(sourced.values()), overflowColor: CHART_NEUTRAL });
  return (id) => sourced.get(id) ?? slots.colorOf(id);
}

export const seatShare = (seats: number, total: number) => formatChartValue((seats / total) * 100, { digits: 1, unit: "%" });

/** "48 held, 50 needed", or only the second half when nobody can be measured against it. */
export const majorityLabel = ({ held, needed, measured }: Pick<ChamberReading, "held" | "needed" | "measured">) =>
  held === null || !measured ? `${formatChartValue(needed)} for a majority` : `${formatChartValue(held)} held, ${formatChartValue(needed)} needed`;
