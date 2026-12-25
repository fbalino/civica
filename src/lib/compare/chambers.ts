import { readChamber, type Chamber } from "@/components/charts/power/chamber";
import { assignColors, CHART_CONTEXT, CHART_PARTY, formatChartValue } from "@/lib/charts";
import type { LegislatureChamber } from "@/lib/legislatures/chamber-view";

/**
 * One country's chambers for the seat charts. A party has one colour in both
 * chambers. The colours are slots that begin anew in each country, largest
 * party first, so the same colour in two countries names two parties.
 */
export function seatChambers(chambers: readonly LegislatureChamber[]): Map<string, Chamber> {
  const seats = new Map<string, number>();
  for (const party of chambers.flatMap(({ parties }) => parties)) seats.set(party.name, (seats.get(party.name) ?? 0) + party.seats);
  const colors = assignColors(
    [...seats].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([name]) => name),
    { slots: CHART_PARTY, overflowColor: CHART_CONTEXT },
  );
  return new Map(
    chambers
      .filter(({ total }) => Number.isInteger(total) && total > 0)
      .map(({ id, name, total, parties, withheldReason }) => [
        id,
        {
          id,
          name,
          total,
          parties: parties.map((party) => ({ id: party.name, name: party.name, seats: party.seats, color: colors.colorOf(party.name) })),
          ...(withheldReason ? { withheld: withheldReason } : null),
        },
      ]),
  );
}

/** Who leads a chamber and whether that is enough, in one sentence. */
export function chamberFinding(chamber: Chamber): string {
  const { blocs, held, needed, total, problem } = readChamber(chamber);
  if (problem || held === null) return chamber.parties.length === 0 && !chamber.withheld ? "Its parties are not on record" : "Its parties are not shown";
  const [largest, second] = blocs;
  const unnamed = blocs.find(({ kind }) => kind === "unattributed")?.seats ?? 0;
  // With so many seats unaccounted for, nobody can say who is short of what.
  if (held < needed && held + unnamed >= needed) return `Parties are on record for ${formatChartValue(total - unnamed)} of ${formatChartValue(total)} seats`;
  if (second?.kind === "party" && second.seats === held) return `${largest.name} and ${second.name} hold as many seats`;
  return held >= needed ? `${largest.name} holds a majority` : `${largest.name} leads, ${formatChartValue(needed - held)} short of a majority`;
}
