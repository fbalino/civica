import { resolvePartyColor } from "@/lib/data/party-colors";
import type { ChamberPartyRow } from "@/lib/db/queries-chamber-composition";
import {
  recordedCoalitionStatus,
  voteDayOf,
  type ChamberComposition,
  type LastResult,
  type VacantSeats,
} from "@/lib/legislatures/composition";

export interface LegislatureParty {
  id: string;
  name: string;
  seats: number;
  color: string;
}

/** Who reported one chamber's seats, and when Civica read it. */
export type SeatSource = { id: string; url: string | null; retrievedAt: string | null };

/** The seats parties won in the chamber's last vote on record: a result with its date, and never who holds them today. */
export interface ChamberLastResult extends Pick<LastResult<ChamberPartyRow>, "votedOn" | "covers" | "newer"> {
  /** Every row of the result. */
  seats: number;
  parties: LegislatureParty[];
  source: SeatSource | null;
}

export interface LegislatureChamber {
  /** Stable id used for keying / routing */
  id: string;
  /** "Lower" | "Upper": the slot the body occupies. Unicameral always "Lower". */
  slot: "lower" | "upper";
  name: string;
  total: number;
  parties: LegislatureParty[];
  /**
   * Why the stored party rows are not shown (`chamber-composition/v1`), as one
   * reader-ready sentence. Null when the composition is shown or absent.
   */
  withheldReason: string | null;
  /** Recorded governing parties, by `LegislatureParty.id`. Empty when unknown. */
  governingPartyIds: string[];
  /** Where the stored party seats come from, shown or withheld; null when unrecorded. */
  source: SeatSource | null;
  /** Only where the seats held now are not on record. */
  last?: ChamberLastResult | null;
  /** The source says that nobody votes for any member. */
  appointed?: boolean;
  /** Seats the source says are vacant. */
  vacant?: VacantSeats | null;
}

const partiesOf = (rows: readonly ChamberPartyRow[]): LegislatureParty[] =>
  rows.map((row, index) => ({
    id: row.id,
    name: row.partyName,
    seats: row.seatCount,
    color: resolvePartyColor({
      recordedColor: row.partyColor,
      partyName: row.partyName,
      countryIso2: row.countryIso2,
      index,
    }),
  }));

const sourceOf = (row: ChamberPartyRow | null | undefined): SeatSource | null =>
  row?.sourceId
    ? { id: row.sourceId, url: row.sourceUrl, retrievedAt: row.sourceRetrievedAt?.toISOString() ?? null }
    : null;

/** Whoever reported the seats a page draws: those held, or those won in the last vote. */
export const seatSourceOf = ({ last, source }: Pick<LegislatureChamber, "last" | "source">): SeatSource | null => last?.source ?? source;

/** The day of the vote the drawn seats come from, where their publisher gives one. */
export const seatVoteOf = (chamber: Pick<LegislatureChamber, "last" | "source">): string | null => {
  const source = seatSourceOf(chamber);
  return chamber.last?.votedOn ?? (source && voteDayOf({ sourceId: source.id, sourceUrl: source.url }));
};

/** The one conversion from a stored composition to a drawable chamber. */
export function toLegislatureChamber(
  body: { id: string; name: string; totalSeats: number | null },
  composition: ChamberComposition<ChamberPartyRow> | undefined,
  slot: "lower" | "upper",
): LegislatureChamber {
  const rows = composition?.parties ?? [];
  const last = composition?.last;
  return {
    id: body.id,
    slot,
    name: body.name.trim(),
    total: composition?.totalSeats ?? body.totalSeats ?? 0,
    parties: partiesOf(rows),
    withheldReason:
      composition?.status === "withheld" ? composition.reason : null,
    governingPartyIds: rows
      .filter(
        (row) => recordedCoalitionStatus(row.isRulingCoalition) === "in_government",
      )
      .map((row) => row.id),
    source: sourceOf(composition?.sourceRow),
    last: last
      ? { votedOn: last.votedOn, covers: last.covers, newer: last.newer, seats: last.seats, parties: partiesOf(last.parties), source: sourceOf(last.sourceRow) }
      : null,
    appointed: composition?.appointed ?? false,
    vacant: composition?.status === "reported" ? composition.vacant : null,
  };
}

/**
 * Party seats of one chamber as the public APIs publish them. `parties` is
 * empty unless the composition is shown, `partyComposition` says why and names
 * the source of the rows, shown or withheld (null when unrecorded), and
 * `isRulingCoalition` is `true` or `null` (unknown), never `false`.
 */
export function publicChamberComposition(
  composition: ChamberComposition<ChamberPartyRow> | undefined,
) {
  return {
    partyComposition: {
      status: composition?.status ?? ("not_recorded" as const),
      reason: composition?.status === "withheld" ? composition.reason : null,
      sourceId: composition?.sourceRow?.sourceId ?? null,
    },
    parties: (composition?.parties ?? []).map((row) => ({
      name: row.partyName,
      seats: row.seatCount,
      color: row.partyColor,
      isRulingCoalition:
        recordedCoalitionStatus(row.isRulingCoalition) === "in_government"
          ? (true as const)
          : null,
    })),
  };
}
