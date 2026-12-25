import type { BrowserParty } from "@/lib/db/queries-parties";

/**
 * The /parties page model. Every party row repeats its country, its chamber,
 * and its sources, so each is stored once and referenced by index. The client
 * restores the rows with `browserPartyRows`.
 */
export interface PartyBrowserModel {
  countries: BrowserParty["country"][];
  chambers: Array<{ name: string; country: number; seatsSource: number | null }>;
  sources: NonNullable<BrowserParty["seatsSource"]>[];
  parties: Array<{
    id: string;
    name: string;
    color: string | null;
    seats: number;
    /** Share of the chamber's party seats, 0–1, to six decimals. */
    share: number | null;
    ruling: boolean;
    chamber: number;
    position: {
      economicLR: number;
      antiPlural: number;
      codedYear: number;
      source: number;
    } | null;
  }>;
}

/** One party as the browser table and compass show it. */
export type BrowserPartyRow = Pick<
  BrowserParty,
  | "id"
  | "partyName"
  | "color"
  | "seatCount"
  | "seatShare"
  | "isRulingCoalition"
  | "country"
  | "chamber"
  | "seatsSource"
> & {
  position: Pick<
    NonNullable<BrowserParty["position"]>,
    "economicLR" | "antiPlural" | "codedYear" | "source"
  > | null;
};

function indexTable<T>() {
  const values: T[] = [];
  const indexes = new Map<string, number>();
  return {
    values,
    index(value: T): number {
      const key = JSON.stringify(value);
      const known = indexes.get(key);
      if (known !== undefined) return known;
      indexes.set(key, values.length);
      return values.push(value) - 1;
    },
  };
}

export function buildPartyBrowserModel(
  parties: readonly BrowserParty[],
): PartyBrowserModel {
  const countries = indexTable<PartyBrowserModel["countries"][number]>();
  const chambers = indexTable<PartyBrowserModel["chambers"][number]>();
  const sources = indexTable<PartyBrowserModel["sources"][number]>();
  return {
    parties: parties.map((party) => ({
      id: party.id,
      name: party.partyName,
      color: party.color,
      seats: party.seatCount,
      share:
        party.seatShare === null ? null : Number(party.seatShare.toFixed(6)),
      ruling: party.isRulingCoalition,
      chamber: chambers.index({
        name: party.chamber,
        country: countries.index(party.country),
        seatsSource: party.seatsSource
          ? sources.index(party.seatsSource)
          : null,
      }),
      position: party.position
        ? {
            economicLR: party.position.economicLR,
            antiPlural: party.position.antiPlural,
            codedYear: party.position.codedYear,
            source: sources.index(party.position.source),
          }
        : null,
    })),
    countries: countries.values,
    chambers: chambers.values,
    sources: sources.values,
  };
}

/** The table and compass rows; rows of one country share one object. */
export function browserPartyRows(model: PartyBrowserModel): BrowserPartyRow[] {
  return model.parties.map((party) => {
    const chamber = model.chambers[party.chamber];
    return {
      id: party.id,
      partyName: party.name,
      color: party.color,
      seatCount: party.seats,
      seatShare: party.share,
      isRulingCoalition: party.ruling,
      country: model.countries[chamber.country],
      chamber: chamber.name,
      seatsSource:
        chamber.seatsSource === null
          ? null
          : model.sources[chamber.seatsSource],
      position: party.position && {
        ...party.position,
        source: model.sources[party.position.source],
      },
    };
  });
}

export interface PartyCoverage {
  totalParties: number;
  partiesWithPosition: number;
  totalSeats: number;
  seatsWithPosition: number;
}

/** Coverage of the listed rows, so the caption and the table always agree. */
export function partyCoverage(
  rows: readonly Pick<BrowserPartyRow, "seatCount" | "position">[],
): PartyCoverage {
  const seats = (counted: typeof rows) =>
    counted.reduce((total, row) => total + row.seatCount, 0);
  const positioned = rows.filter((row) => row.position !== null);
  return {
    totalParties: rows.length,
    partiesWithPosition: positioned.length,
    totalSeats: seats(rows),
    seatsWithPosition: seats(positioned),
  };
}
