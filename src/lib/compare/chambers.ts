import { readChamber, type Chamber } from "@/components/charts/power/chamber";
import { CHART_NEUTRAL, CHART_PARTY, formatChartValue } from "@/lib/charts";
import { has, leads, whoControls } from "@/lib/country/chamber-answer";
import { isNoOneParty, partiesToDraw, standingOf } from "@/lib/country/chambers";
import type { LegislatureChamber } from "@/lib/legislatures/chamber-view";

/** "CDU" of "Christian Democratic Union (CDU)", for the names around an arc. */
const abbreviation = (name: string) => /\(([^()\s]{2,8})\)$/.exec(name)?.[1];

/**
 * One country's chambers for the seat charts. A party has one color in both
 * chambers. The colors are slots that begin anew in each country, and go first
 * to the parties with the largest share of either chamber: a second chamber is
 * small, and by seats alone its parties would be left without one. Each chamber
 * is a chart with a key of its own, so a party past the last slot takes one
 * that nobody in its chambers has. Where there is none left it takes the dark
 * neutral, never the pale one of "Others".
 */
export function seatChambers(chambers: readonly LegislatureChamber[]): Map<string, Chamber> {
  const named = chambers.map((chamber) => new Map(partiesToDraw(chamber).filter(({ name }) => !isNoOneParty(name)).map(({ name, seats }) => [name, chamber.total > 0 ? seats / chamber.total : 0])));
  const share = (name: string) => Math.max(...named.map((shares) => shares.get(name) ?? 0));
  const names = [...new Set(named.flatMap((shares) => [...shares.keys()]))].sort((a, b) => share(b) - share(a) || (a < b ? -1 : 1));
  const colors = new Map<string, string>();
  for (const name of names) {
    const beside = new Set(named.filter((shares) => shares.has(name)).flatMap((shares) => [...shares.keys()].map((other) => colors.get(other))));
    const unused = CHART_PARTY.find((slot) => ![...colors.values()].includes(slot));
    colors.set(name, unused ?? CHART_PARTY.find((slot) => !beside.has(slot)) ?? CHART_NEUTRAL);
  }
  return new Map(
    chambers
      .filter(({ total }) => Number.isInteger(total) && total > 0)
      .map((own) => [own, partiesToDraw(own)] as const)
      .map(([{ id, name, total, withheldReason, last, ...own }, parties]) => [
        id,
        {
          id,
          name,
          total,
          parties: parties.map((party) =>
            isNoOneParty(party.name)
              ? { id: party.name, name: party.name, seats: party.seats, remainder: true }
              : { id: party.name, name: party.name, short: abbreviation(party.name), seats: party.seats, color: colors.get(party.name) },
          ),
          ...standingOf({ ...own, last }),
          ...(withheldReason && !last ? { withheld: withheldReason } : null),
        },
      ]),
  );
}

/** Who leads a chamber and whether that is enough, in one sentence, as far as the record can say. */
export function chamberFinding(chamber: Chamber): string {
  const { blocs, held, needed, total, problem, measured } = readChamber(chamber);
  if (chamber.won && !problem) return whoControls([chamber]).answer!.headline;
  if (problem && chamber.noMajority) return `${formatChartValue(total)} seats, all appointed`;
  if (chamber.noMajority && !problem) return `${formatChartValue(chamber.parties.reduce((sum, { seats }) => sum + seats, 0))} of ${formatChartValue(total)} seats are appointed`;
  if (problem || held === null) return `${formatChartValue(total)} seats`;
  const [largest, second] = blocs;
  if (second?.kind === "party" && second.seats === held) return `${largest.name} and ${second.name} hold as many seats`;
  if (measured) return held >= needed ? `${largest.name} ${has(largest.name)} a majority` : `${largest.name} ${leads(largest.name)}, ${formatChartValue(needed - held)} short of a majority`;
  const unnamed = blocs.find(({ kind }) => kind === "unattributed")?.seats ?? 0;
  return `Parties are on record for ${formatChartValue(total - unnamed)} of ${formatChartValue(total)} seats`;
}

/** What the finding leaves out: how much was voted on, what is not on record since, and which seats are vacant. */
export function chamberRemark(chamber: Chamber): string | null {
  const { answer, remarks } = whoControls([chamber]);
  return [answer?.past ? answer.detail : null, remarks].filter(Boolean).join(" ") || null;
}
