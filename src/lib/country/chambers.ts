import type { Chamber } from "@/components/charts/power/chamber";
import type { LegislatureData } from "@/lib/factbook/legislature";
import type { LegislatureChamber } from "@/lib/legislatures/chamber-view";
import type { FactbookChamber } from "./factbook-government";

/** Names a source gives to members outside any one party. They hold seats together, but are nobody's party. */
const NO_ONE_PARTY = /^(?:others?|independents?(?: \(.*\))?|non-party|non-partisan|non-affiliated|(?:appointed|elected|nominated) members|crossbench|the speaker)$/i;
export const isNoOneParty = (name: string) => NO_ONE_PARTY.test(name);

/** What the record says of a chamber beside its seats, for every chart that draws it. */
export const standingOf = ({ parties, source }: Pick<LegislatureChamber, "parties" | "source">): Pick<Chamber, "unsigned" | "noMajority"> => ({
  ...(source === null && parties.length > 0 ? { unsigned: true } : null),
  // A council whose members are all appointed is won by nobody.
  ...(parties.length > 0 && parties.every(({ name }) => /^appointed\b/i.test(name)) ? { noMajority: true } : null),
});

/** "Broad Front (FA)" as a name and what to print where there is no room. */
function nameAndShort(name: string): { name: string; short?: string } {
  const [, own, short] = name.match(/^(.+?) \(([\p{Lu}][\p{L}\d+./-]{0,7})\)$/u) ?? [];
  return own ? { name: own, short } : { name };
}

interface Named {
  name: string;
  short?: string;
}

const letters = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "");
/** "Labour Party" and "Labour", "Bharatiya Janata Party" and "BJP": sources shorten one chamber's names and not the other's. */
const stem = (name: string) => letters(name).toLowerCase().replace(/\s*\([^)]*\)/g, "").replace(/^the /, "").replace(/ party$/, "").trim();
const initials = (name: string) => letters(name).replace(/[^\p{L} ]+/gu, " ").split(/\s+/).filter((word) => /^\p{Lu}/u.test(word)).map((word) => word[0]).join("");
const shortened = (long: Named, name: string) => name.length > 1 && (long.short ?? initials(long.name)) === name;
const sameParty = (a: Named, b: Named) => stem(a.name) === stem(b.name) || (a.short !== undefined && a.short === b.short) || shortened(a, b.name) || shortened(b, a.name);

/** Said of a chamber whose seats are recorded and whose parties are not. */
export const NO_PARTY_SEATS = "Civica holds no seats by party for this chamber.";

/**
 * The chambers as the charts take them, the lower house first. A party has one
 * id in both chambers, so it keeps its color between them. A color is passed
 * on only when a source records it.
 */
export function chambersOfLegislature(data: LegislatureData | null): Chamber[] {
  if (!data) return [];
  const lowerHouse: (Named & { id: string })[] = [];
  return [data.lower, ...(data.upper ? [data.upper] : [])]
    .filter(({ total }) => Number.isInteger(total) && total > 0)
    .map(({ id, name, total, parties, withheldReason, source }, chamber) => {
      const taken = new Set<string>();
      return {
        id,
        name,
        total,
        ...standingOf({ parties, source }),
        withheld: withheldReason ?? (parties.length === 0 ? NO_PARTY_SEATS : undefined),
        parties: parties.map((party) => {
          const words = nameAndShort(party.name);
          const known = chamber === 0 ? undefined : lowerHouse.find((other) => !taken.has(other.id) && sameParty(other, words));
          const own = { ...words, id: known?.id ?? words.name.toLowerCase() };
          // Two names of one chamber are two parties, whatever they look like.
          while (taken.has(own.id)) own.id += ", another";
          taken.add(own.id);
          if (chamber === 0) lowerHouse.push(own);
          return { ...own, seats: party.seats, color: party.color.startsWith("var(") ? undefined : party.color, remainder: isNoOneParty(party.name) || undefined };
        }),
      };
    });
}

/** The color a candidate's party has in the chamber, when the two names meet: "FA" and "Broad Front (FA)". */
export function partyIdOf(party: string | null, chambers: readonly Chamber[]): string | null {
  if (!party) return null;
  const wanted = party.toLowerCase();
  const found = chambers.flatMap(({ parties }) => parties).find(({ id, short, remainder }) => !remainder && (id === wanted || short?.toLowerCase() === wanted));
  return found?.id ?? null;
}

/** One chamber as two sources count it, where they do not agree. */
export interface SizeGap {
  /** The chamber on record. Null for one only the Factbook names. */
  recorded: { id: string; name: string; seats: number } | null;
  factbook: { name: string; seats: number } | null;
}

/**
 * Where the chambers on record and the Factbook's differ in number or in size.
 * The government map is drawn from one and the seats from the other, so a
 * reader who sees both has to be told.
 */
export function sizeGaps(chambers: readonly Chamber[], factbook: readonly FactbookChamber[]): SizeGap[] {
  if (chambers.length === 0 || factbook.length === 0) return [];
  const own = chambers.map(({ id, name, total }, i) => ({ id, name, seats: total, slot: i === 0 ? "lower" : "upper" }));
  const printed = factbook.map(({ name, seats, slot }) => ({ name, seats, slot: slot === "only" ? "lower" : slot }));
  const pairs = ["lower", "upper"].map((slot) => ({ recorded: own.find((each) => each.slot === slot) ?? null, factbook: printed.find((each) => each.slot === slot) ?? null }));
  return pairs
    .filter(({ recorded, factbook: other }) => recorded?.seats !== other?.seats)
    .map(({ recorded, factbook: other }) => ({ recorded: recorded && { id: recorded.id, name: recorded.name, seats: recorded.seats }, factbook: other && { name: other.name, seats: other.seats } }));
}
