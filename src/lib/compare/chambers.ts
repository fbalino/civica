import { readChamber, type Chamber } from "@/components/charts/power/chamber";
import { assignColors, CHART_CONTEXT, CHART_PARTY, formatChartValue } from "@/lib/charts";
import type { LegislatureChamber } from "@/lib/legislatures/chamber-view";

/** What sources call the seats they do not give to a party. They are not one bloc that leads or wins. */
const NO_ONE_PARTY = new Set(["other", "others", "independent", "independents", "non-affiliated"]);

/** "CDU" of "Christian Democratic Union (CDU)", for the names around an arc. */
const abbreviation = (name: string) => /\(([^()\s]{2,8})\)$/.exec(name)?.[1];

/**
 * One country's chambers for the seat charts. A party has one colour in both
 * chambers. The colours are slots that begin anew in each country, largest
 * party first.
 */
export function seatChambers(chambers: readonly LegislatureChamber[]): Map<string, Chamber> {
  const seats = new Map<string, number>();
  for (const party of chambers.flatMap(({ parties }) => parties)) {
    if (!NO_ONE_PARTY.has(party.name.toLowerCase())) seats.set(party.name, (seats.get(party.name) ?? 0) + party.seats);
  }
  const colors = assignColors(
    [...seats].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([name]) => name),
    { slots: CHART_PARTY, overflowColor: CHART_CONTEXT },
  );
  return new Map(
    chambers
      .filter(({ total }) => Number.isInteger(total) && total > 0)
      .map(({ id, name, total, parties, withheldReason, source }) => [
        id,
        {
          id,
          name,
          total,
          parties: parties.map((party) =>
            NO_ONE_PARTY.has(party.name.toLowerCase())
              ? { id: party.name, name: party.name, seats: party.seats, remainder: true }
              : { id: party.name, name: party.name, short: abbreviation(party.name), seats: party.seats, color: colors.colorOf(party.name) },
          ),
          // Rows without a source hold state delegations and appointees beside parties, and nothing stored tells them apart.
          unmeasured: source === null,
          ...(withheldReason ? { withheld: withheldReason } : null),
        },
      ]),
  );
}

/** Who leads a chamber and whether that is enough, in one sentence, as far as the record can say. */
export function chamberFinding(chamber: Chamber): string {
  const { blocs, held, needed, total, problem, measured } = readChamber(chamber);
  if (problem || held === null) return `${formatChartValue(total)} seats`;
  const [largest, second] = blocs;
  if (second?.kind === "party" && second.seats === held) return `${largest.name} and ${second.name} hold as many seats`;
  if (measured) return held >= needed ? `${largest.name} holds a majority` : `${largest.name} leads, ${formatChartValue(needed - held)} short of a majority`;
  const unnamed = blocs.find(({ kind }) => kind === "unattributed")?.seats ?? 0;
  return held + unnamed >= needed && held < needed
    ? `Parties are on record for ${formatChartValue(total - unnamed)} of ${formatChartValue(total)} seats`
    : `${largest.name}: ${formatChartValue(held)} of ${formatChartValue(total)} seats`;
}
