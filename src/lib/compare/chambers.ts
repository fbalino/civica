import { readChamber, type Chamber } from "@/components/charts/power/chamber";
import { assignColors, CHART_CONTEXT, CHART_PARTY, formatChartValue } from "@/lib/charts";
import { has, leads } from "@/lib/country/chamber-answer";
import { isNoOneParty, standingOf } from "@/lib/country/chambers";
import type { LegislatureChamber } from "@/lib/legislatures/chamber-view";

/** "CDU" of "Christian Democratic Union (CDU)", for the names around an arc. */
const abbreviation = (name: string) => /\(([^()\s]{2,8})\)$/.exec(name)?.[1];

/**
 * One country's chambers for the seat charts. A party has one color in both
 * chambers. The colors are slots that begin anew in each country, largest
 * party first.
 */
export function seatChambers(chambers: readonly LegislatureChamber[]): Map<string, Chamber> {
  const seats = new Map<string, number>();
  for (const party of chambers.flatMap(({ parties }) => parties)) {
    if (!isNoOneParty(party.name)) seats.set(party.name, (seats.get(party.name) ?? 0) + party.seats);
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
            isNoOneParty(party.name)
              ? { id: party.name, name: party.name, seats: party.seats, remainder: true }
              : { id: party.name, name: party.name, short: abbreviation(party.name), seats: party.seats, color: colors.colorOf(party.name) },
          ),
          ...standingOf({ parties, source }),
          ...(withheldReason ? { withheld: withheldReason } : null),
        },
      ]),
  );
}

/** Who leads a chamber and whether that is enough, in one sentence, as far as the record can say. */
export function chamberFinding(chamber: Chamber): string {
  const { blocs, held, needed, total, problem, measured } = readChamber(chamber);
  if (chamber.noMajority && !problem) return `${formatChartValue(chamber.parties.reduce((sum, { seats }) => sum + seats, 0))} of ${formatChartValue(total)} seats are appointed`;
  if (problem || held === null) return `${formatChartValue(total)} seats`;
  const [largest, second] = blocs;
  if (second?.kind === "party" && second.seats === held) return `${largest.name} and ${second.name} hold as many seats`;
  if (measured) return held >= needed ? `${largest.name} ${has(largest.name)} a majority` : `${largest.name} ${leads(largest.name)}, ${formatChartValue(needed - held)} short of a majority`;
  const unnamed = blocs.find(({ kind }) => kind === "unattributed")?.seats ?? 0;
  return held + unnamed >= needed && held < needed
    ? `Parties are on record for ${formatChartValue(total - unnamed)} of ${formatChartValue(total)} seats`
    : `${largest.name}: ${formatChartValue(held)} of ${formatChartValue(total)} seats`;
}
