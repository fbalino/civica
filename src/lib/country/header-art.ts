import { chamberArt, seatArt, type BandArt } from "@/components/charts/power/band";
import { hasReach } from "@/components/charts/world/locator";
import type { LegislatureData } from "@/lib/factbook/legislature";
import { seatSourceOf, seatVoteOf } from "@/lib/legislatures/chamber-view";
import { chambersOfLegislature, chambersWithParties } from "./chambers";
import { writtenDate } from "./dates";
import type { FactbookChamber } from "./factbook-government";

/** The line that says what the dots are, and whose count they are. */
export interface HeaderNote {
  words: string;
  source: string;
}

export interface HeaderArt {
  art: BandArt;
  note: HeaderNote | null;
}

const PUBLISHERS: Readonly<Record<string, string>> = { ipu_parline: "IPU Parline", wikidata: "Wikidata" };
const dots = (name: string, total: number) => `${name}: ${total.toLocaleString("en-US")} ${total === 1 ? "seat, one dot" : "seats, one dot each"}`;

/**
 * The picture of a country page's header: the seats of the lower or only
 * chamber, counted as the Legislature section counts them. Where that section
 * draws the record, so does this; where it can only give the CIA World
 * Factbook's figures, those seats in gray; else the country's outline.
 */
export function headerArt({ legislature, factbook, iso3 }: { legislature: LegislatureData | null; factbook: readonly FactbookChamber[]; iso3: string | null }): HeaderArt {
  const chambers = chambersOfLegislature(legislature);
  const lower = legislature?.lower;
  const chamber = chambers.find(({ id }) => id === lower?.id);
  const art = lower ? chamberArt(chambers, lower.id) : null;
  const printed = factbook.find(({ slot }) => slot !== "upper");
  const printedSeats = printed && printed.seats > 0 ? printed : null;
  if (lower && chamber && art?.kind === "seats" && (chambersWithParties(chambers).length > 0 || !printedSeats)) {
    const total = art.blocs.reduce((sum, { seats }) => sum + seats, 0);
    const vote = seatVoteOf(lower);
    const source = seatSourceOf(lower);
    const won = chamber.won;
    const read = source?.retrievedAt ? writtenDate(source.retrievedAt.slice(0, 10)) : null;
    const publisher = source ? PUBLISHERS[source.id] : undefined;
    return {
      art,
      note: {
        words: `${dots(chamber.name, total)}${won ? `. In color, the seats ${won.covers === "part" ? "voted on in" : won.covers === "after" ? "as they stood after the vote of" : "won in"} ${writtenDate(won.votedOn.slice(0, 7))}` : ""}`,
        source: publisher ? [publisher, vote ? `election of ${writtenDate(vote.slice(0, 7))}` : null, read ? `read ${read}` : null].filter(Boolean).join(", ") : "Civica’s record, which names no publisher",
      },
    };
  }
  if (printedSeats) {
    return { art: seatArt([{ seats: printedSeats.seats }]), note: { words: dots(printedSeats.name, printedSeats.seats), source: "CIA World Factbook, January 2026" } };
  }
  return { art: iso3 && hasReach(iso3) ? { kind: "outline", iso3 } : null, note: null };
}
