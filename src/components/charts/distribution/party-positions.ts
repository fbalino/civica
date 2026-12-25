export interface PartyPosition {
  /** The party's canonical id. Rows that repeat one, such as a party in two chambers, are read once. */
  id: string;
  name: string;
  country: { key: string; name: string };
  /** Its share of the seats on record, in percent: the size of its dot. Give it for every party or for none. */
  share?: number;
  /** A sourced party color. Without one it takes a palette slot, largest party first. */
  color?: string;
  /** The coded position, or null when the dataset has none for this party. */
  position: { x: number; y: number; codedYear: number } | null;
}

export type CodedParty = PartyPosition & { position: NonNullable<PartyPosition["position"]> };

export type ExclusionReason = "not_coded" | "coded_too_early" | "shared_position" | "outside_scale";

export interface ExcludedParty {
  party: PartyPosition;
  reason: ExclusionReason;
}

/** Positions coded before this year describe a party system too old to draw as current. */
export const EARLIEST_CODED_YEAR = 2010;

/**
 * Splits parties into those whose position can be drawn and those left out,
 * with the reason. One coded record matched to several parties describes at
 * most one of them, and nothing says which, so none of them is drawn.
 */
export function partyPositions(
  rows: readonly PartyPosition[],
  { earliest = EARLIEST_CODED_YEAR, scales }: { earliest?: number; /** The published ranges. A position outside them is a fault in the record. */ scales?: Record<"x" | "y", readonly [number, number]> } = {},
): { drawn: CodedParty[]; excluded: ExcludedParty[] } {
  const parties = [...new Map(rows.map((row) => [row.id, row])).values()];
  const recordOf = ({ country, position }: PartyPosition) =>
    position && [country.key, position.x, position.y, position.codedYear].join(" ");
  const holders = new Map<string, number>();
  for (const party of parties) {
    const record = recordOf(party);
    if (record) holders.set(record, (holders.get(record) ?? 0) + 1);
  }
  const isOutside = (position: CodedParty["position"]) =>
    scales !== undefined && (["x", "y"] as const).some((axis) => position[axis] < Math.min(...scales[axis]) || position[axis] > Math.max(...scales[axis]));
  const drawn: CodedParty[] = [];
  const excluded: ExcludedParty[] = [];
  for (const party of parties) {
    const { position } = party;
    if (!position) excluded.push({ party, reason: "not_coded" });
    else if (position.codedYear < earliest) excluded.push({ party, reason: "coded_too_early" });
    else if ((holders.get(recordOf(party) as string) as number) > 1) excluded.push({ party, reason: "shared_position" });
    else if (isOutside(position)) excluded.push({ party, reason: "outside_scale" });
    else drawn.push({ ...party, position });
  }
  return { drawn, excluded };
}

/** Why a party is left out, for readers. */
export function exclusionText({ party, reason }: { party: { position: { codedYear: number } | null }; reason: ExclusionReason }): string {
  if (reason === "not_coded") return "no coded position";
  if (reason === "coded_too_early") return `last coded in ${party.position?.codedYear}`;
  if (reason === "outside_scale") return "its recorded position lies outside the published scale";
  return "shares one coded record with another party";
}
