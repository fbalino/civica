import { resolvePartyColor } from "@/lib/data/party-colors";
import type { ChamberPartyRow } from "@/lib/db/queries-chamber-composition";
import {
  recordedCoalitionStatus,
  type ChamberComposition,
} from "@/lib/legislatures/composition";

export interface LegislatureParty {
  id: string;
  name: string;
  seats: number;
  color: string;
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
  source: { id: string; url: string | null; retrievedAt: string | null } | null;
}

/** The one conversion from a stored composition to a drawable chamber. */
export function toLegislatureChamber(
  body: { id: string; name: string; totalSeats: number | null },
  composition: ChamberComposition<ChamberPartyRow> | undefined,
  slot: "lower" | "upper",
): LegislatureChamber {
  const rows = composition?.parties ?? [];
  const sourced = composition?.sourceRow;
  const parties = rows.map((row, index) => ({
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
  return {
    id: body.id,
    slot,
    name: body.name,
    total: composition?.totalSeats ?? body.totalSeats ?? 0,
    parties,
    withheldReason:
      composition?.status === "withheld" ? composition.reason : null,
    governingPartyIds: rows
      .filter(
        (row) => recordedCoalitionStatus(row.isRulingCoalition) === "in_government",
      )
      .map((row) => row.id),
    source: sourced?.sourceId
      ? {
          id: sourced.sourceId,
          url: sourced.sourceUrl,
          retrievedAt: sourced.sourceRetrievedAt?.toISOString() ?? null,
        }
      : null,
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
