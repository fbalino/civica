import { chambersOf, fieldOf, lineOf } from "@/lib/country/factbook-government";
import type { VacantSeats } from "./composition";

/** What the CIA World Factbook says of a chamber that its party rows cannot. */
export interface FactbookChamberLines {
  renewal: "whole" | "part" | null;
  appointed: boolean;
  vacant: VacantSeats | null;
}

const HEADINGS = {
  only: "Legislative branch",
  lower: "Legislative branch - lower chamber",
  upper: "Legislative branch - upper chamber",
} as const;

/** The fields of the Government section this file reads, for a query that leaves the rest of it in the database. */
export const CHAMBER_FIELDS = [
  ...Object.values(HEADINGS).flatMap((heading) => ["legislature name", "chamber name", "number of seats", "scope of elections", "note"].map((field) => [heading, field] as const)),
  ["Constitution", "amendment process"],
] as const;

const RENEWAL: Readonly<Record<string, FactbookChamberLines["renewal"]>> = { "full renewal": "whole", "partial renewal": "part" };

/**
 * Seats the source says are vacant, with its own words for them. Two shapes
 * occur: a count ("leaving 26 seats vacant") and a group whose seats have all
 * stayed empty ("all seats of Turkish Cypriot members have remained vacant").
 */
function vacantIn(texts: readonly (string | null)[]): VacantSeats | null {
  for (const text of texts) {
    if (!text) continue;
    const majority = Number(text.match(/\bparliamentary majority consists of (\d+) seats\b/)?.[1]) || null;
    const counted = text.match(/[^;.:\n]*? leaving (\d+) seats vacant\b/);
    if (counted) return { seats: Number(counted[1]), words: counted[0].trim(), majority };
    const group = text.match(/\ball seats of [^;.]+? members have remained vacant since \d{4}\b/)?.[0];
    if (group) return { seats: null, words: group, majority };
  }
  return null;
}

const plainName = (name: string) => name.toLowerCase().replace(/[’']/g, "'").replace(/^the /, "");

/**
 * The lines on the only or lower chamber, or on the upper one. The two records
 * can name different bodies: Guinea's elected assembly followed the appointed
 * council the Factbook still describes, so who fills it needs the same `name`.
 */
export function factbookChamberLines(government: unknown, slot: "lower" | "upper", name: string): FactbookChamberLines {
  const isSingle = lineOf(government, HEADINGS.only, "number of seats") !== null;
  if (isSingle && slot === "upper") return { renewal: null, appointed: false, vacant: null };
  const heading = isSingle ? HEADINGS.only : HEADINGS[slot];
  const chamber = chambersOf(government).find((each) => each.slot === (isSingle ? "only" : slot));
  return {
    renewal: RENEWAL[lineOf(government, heading, "scope of elections")?.toLowerCase() ?? ""] ?? null,
    appointed: chamber?.filled === "by appointment" && plainName(chamber.name) === plainName(name),
    // The constitution of a country with two chambers does not say whose seats it means.
    vacant: vacantIn([fieldOf(government, heading, "note"), isSingle ? fieldOf(government, "Constitution", "amendment process") : null]),
  };
}
