import type { PartyCompositionRow } from "./composition-writer";

export interface IpuPartySeatResult {
  party: string;
  total_number_of_seats: number;
  vote_breakdown: Array<{ label: { en: string }; value: number }>;
}

export interface IpuCompositionSelection {
  kind: "complete" | "partial_renewal";
  proposed: PartyCompositionRow[];
  sumSeats: number;
  chamberTotalSeats: number | null;
  hasFullComposition: boolean;
}

/**
 * Derive proposed chamber party rows from IPU Parline `seats_per_parties`,
 * preferring `Full composition` vote-breakdown entries when published and
 * flagging staggered/partial renewals when reported seats cover <70% of the
 * chamber total without a `Full composition` breakdown.
 */
export function selectIpuPartyComposition(
  partyResults: readonly IpuPartySeatResult[],
  partyNames: ReadonlyMap<string, string>,
  chamberTotalSeats: number | null,
): IpuCompositionSelection {
  const proposed: PartyCompositionRow[] = [];
  let hasFullComposition = false;

  for (const result of partyResults) {
    const partyCode = result.party;
    const partyName = partyNames.get(partyCode) ?? partyCode;
    const fullComp = result.vote_breakdown.find(
      (vb) => vb.label.en === "Full composition",
    );
    if (fullComp) hasFullComposition = true;
    const seats = fullComp ? fullComp.value : result.total_number_of_seats;
    if (seats <= 0) continue;
    proposed.push({
      sourcePartyId: partyCode,
      partyName,
      seatCount: seats,
    });
  }

  const sumSeats = proposed.reduce((sum, row) => sum + row.seatCount, 0);
  const isPartialRenewal =
    !hasFullComposition &&
    chamberTotalSeats !== null &&
    chamberTotalSeats > 0 &&
    sumSeats > 0 &&
    sumSeats < chamberTotalSeats * 0.7;

  return {
    kind: isPartialRenewal ? "partial_renewal" : "complete",
    proposed,
    sumSeats,
    chamberTotalSeats,
    hasFullComposition,
  };
}
