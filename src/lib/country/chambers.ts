import type { Chamber } from "@/components/charts/power/chamber";
import type { LegislatureData } from "@/lib/factbook/legislature";

/** Names a source gives to members outside any one party. They hold seats together, but are nobody's party. */
const NO_ONE_PARTY = /^(?:others?|independents?(?: \(.*\))?|non-party|non-partisan|appointed members|crossbench|the speaker)$/i;

/** "Broad Front (FA)" as a name and what to print where there is no room. */
function nameAndShort(name: string): { name: string; short?: string } {
  const [, own, short] = name.match(/^(.+?) \(([\p{Lu}][\p{L}\d+./-]{0,7})\)$/u) ?? [];
  return own ? { name: own, short } : { name };
}

/**
 * The chambers as the charts take them, the lower house first. A party has one
 * id in both chambers, so it keeps its colour between them. A colour is passed
 * on only when a source records it.
 */
export function chambersOfLegislature(data: LegislatureData | null): Chamber[] {
  if (!data) return [];
  return [data.lower, ...(data.upper ? [data.upper] : [])]
    .filter(({ total }) => Number.isInteger(total) && total > 0)
    .map(({ id, name, total, parties, withheldReason }) => ({
      id,
      name,
      total,
      withheld: withheldReason ?? undefined,
      parties: parties.map((party) => {
        const words = nameAndShort(party.name);
        return { ...words, id: words.name.toLowerCase(), seats: party.seats, color: party.color.startsWith("var(") ? undefined : party.color, remainder: NO_ONE_PARTY.test(party.name) || undefined };
      }),
    }));
}

/** The colour a candidate's party has in the chamber, when the two names meet: "FA" and "Broad Front (FA)". */
export function partyIdOf(party: string | null, chambers: readonly Chamber[]): string | null {
  if (!party) return null;
  const wanted = party.toLowerCase();
  const found = chambers.flatMap(({ parties }) => parties).find(({ id, short, remainder }) => !remainder && (id === wanted || short?.toLowerCase() === wanted));
  return found?.id ?? null;
}
