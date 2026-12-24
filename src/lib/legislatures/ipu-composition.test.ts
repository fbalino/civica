import assert from "node:assert/strict";
import test from "node:test";

import {
  selectIpuPartyComposition,
  type IpuPartySeatResult,
} from "./ipu-composition";

const partyNames = new Map<string, string>([
  ["A", "Party A"],
  ["B", "Party B"],
]);

test("selectIpuPartyComposition uses Full composition when provided even on staggered chambers", () => {
  const results: IpuPartySeatResult[] = [
    {
      party: "A",
      total_number_of_seats: 18,
      vote_breakdown: [{ label: { en: "Full composition" }, value: 52 }],
    },
    {
      party: "B",
      total_number_of_seats: 15,
      vote_breakdown: [{ label: { en: "Full composition" }, value: 48 }],
    },
  ];
  const selection = selectIpuPartyComposition(results, partyNames, 100);
  assert.equal(selection.kind, "complete");
  assert.equal(selection.hasFullComposition, true);
  assert.equal(selection.sumSeats, 100);
  assert.deepEqual(selection.proposed, [
    { sourcePartyId: "A", partyName: "Party A", seatCount: 52 },
    { sourcePartyId: "B", partyName: "Party B", seatCount: 48 },
  ]);
});

test("selectIpuPartyComposition flags partial_renewal when total seats < 70% without Full composition", () => {
  const results: IpuPartySeatResult[] = [
    { party: "A", total_number_of_seats: 18, vote_breakdown: [] },
    { party: "B", total_number_of_seats: 15, vote_breakdown: [] },
  ];
  const selection = selectIpuPartyComposition(results, partyNames, 100);
  assert.equal(selection.kind, "partial_renewal");
  assert.equal(selection.hasFullComposition, false);
  assert.equal(selection.sumSeats, 33);
  assert.equal(selection.chamberTotalSeats, 100);
});

test("selectIpuPartyComposition accepts full renewals at or above 70% of chamber total", () => {
  const results: IpuPartySeatResult[] = [
    { party: "A", total_number_of_seats: 40, vote_breakdown: [] },
    { party: "B", total_number_of_seats: 30, vote_breakdown: [] },
  ];
  const selection = selectIpuPartyComposition(results, partyNames, 100);
  assert.equal(selection.kind, "complete");
  assert.equal(selection.sumSeats, 70);
});
