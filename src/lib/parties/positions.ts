import { partyPositions, type ExclusionReason, type PartyPosition } from "@/components/charts/distribution/party-positions";
import type { BrowserParty } from "@/lib/db/queries-parties";

/** V-Party's published ranges: economic left to right, and anti-pluralism. */
export const PARTY_SCALES = { x: [-4, 4], y: [0, 1] } as const;

const nameKey = ({ country, partyName }: BrowserParty) => `${country.slug}|${partyName.toLowerCase()}`;

/**
 * The parties with a V-Party record, each once, as `PartyScatter` reads them.
 *
 * One record is one party. A party seated in two chambers often has two names
 * ("Labour" in the Lords, "Labour Party" in the Commons), and both rows are
 * matched to its one record: that is one party, and one dot. Two rows of the
 * same chamber cannot be one party, so a record matched to both describes at
 * most one of them. Those stay apart, and `partyPositions` leaves them out.
 */
export function partiesWithRecord(parties: readonly BrowserParty[], colorOf?: (party: BrowserParty) => string | undefined): { positions: PartyPosition[]; keyOf: (party: BrowserParty) => string | null } {
  const placed = parties.filter((party) => party.position);
  const recordOf = ({ country, position }: BrowserParty) => [country.slug, position!.economicLR, position!.antiPlural, position!.codedYear].join("|");
  const shared = new Set<string>();
  for (const [record, holders] of Map.groupBy(placed, recordOf)) {
    const chambers = Map.groupBy(holders, ({ chamberId }) => chamberId);
    if ([...chambers.values()].some((rows) => new Set(rows.map(nameKey)).size > 1)) shared.add(record);
  }
  const keyOf = (party: BrowserParty) => (party.position ? (shared.has(recordOf(party)) ? nameKey(party) : recordOf(party)) : null);
  const positions = [...Map.groupBy(placed, (party) => keyOf(party)!)].map(([id, rows]): PartyPosition => {
    // The lower or only chamber speaks for a party that sits there. Its share of an upper one can be twice as large.
    const [main] = [...rows].sort((a, b) => Number(a.chamberType === "upper") - Number(b.chamberType === "upper") || (b.seatShare ?? 0) - (a.seatShare ?? 0));
    const { country, partyName, position, seatShare } = main;
    return {
      id,
      name: partyName,
      country: { key: country.slug, name: country.name },
      share: (seatShare ?? 0) * 100,
      color: colorOf?.(main),
      position: { x: position!.economicLR, y: position!.antiPlural, codedYear: position!.codedYear },
    };
  });
  return { positions, keyOf };
}

/** For each party row, why its V-Party record is not shown. Nothing for a row that may show it, or has none. */
export function positionVerdicts(parties: readonly BrowserParty[]): { drawn: number; leftOut: Map<string, ExclusionReason> } {
  const { positions, keyOf } = partiesWithRecord(parties);
  const { drawn, excluded } = partyPositions(positions, { scales: PARTY_SCALES });
  const reasons = new Map(excluded.map(({ party, reason }) => [party.id, reason]));
  return {
    drawn: drawn.length,
    leftOut: new Map(
      parties.flatMap((party) => {
        const reason = reasons.get(keyOf(party) ?? "");
        return reason ? [[party.id, reason] as const] : [];
      }),
    ),
  };
}
