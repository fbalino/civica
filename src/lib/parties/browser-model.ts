import type {
  BrowserParty,
  PartyBrowserData,
  PartyBrowserFacets,
  WithheldChamber,
} from "@/lib/db/queries-parties";
import type { ExclusionReason } from "@/components/charts/distribution/party-positions";
import type { RecordedCoalitionStatus } from "@/lib/legislatures/composition";
import { isGroupRow } from "./group-rows";
import { positionVerdicts } from "./positions";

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
    seats: number;
    /** Share of the chamber's recorded size, 0–1, to six decimals. */
    share: number | null;
    /** Only where a governing role is recorded: it is for few of the rows. */
    coalition?: Exclude<RecordedCoalitionStatus, "not_recorded">;
    chamber: number;
    /** Seats of several parties or of none, counted together: "Others". */
    group?: true;
    /** V-Party has a record, and why it may not be shown. Its values then stay out of the page. */
    leftOut?: { reason: ExclusionReason; codedYear: number };
    position: {
      economicLR: number;
      antiPlural: number;
      codedYear: number;
      source: number;
    } | null;
  }>;
  /** Counts over exactly the listed rows. */
  facets: Omit<PartyBrowserFacets, "countries" | "regions" | "totalParties" | "partiesWithPosition" | "distinctPartiesWithPosition" | "seatsWithPosition"> & {
    /** Rows that name a party, and rows that count several or none. */
    partyRows: number;
    groupRows: number;
    /** Different parties whose position is drawn, and so shown. */
    placedParties: number;
    /** Chambers whose record names no source for the seats. */
    chambersWithoutSource: number;
  };
  /** Chambers left out of the rows and of every count, with the reason. */
  withheldChambers: Array<
    Omit<WithheldChamber, "country"> & { country: string }
  >;
}

/** One party as the browser table and compass show it. */
export type BrowserPartyRow = Pick<
  BrowserParty,
  | "id"
  | "partyName"
  | "seatCount"
  | "seatShare"
  | "coalitionStatus"
  | "country"
  | "chamber"
  | "seatsSource"
> & {
  group: boolean;
  leftOut?: { reason: ExclusionReason; codedYear: number };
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

export function buildPartyBrowserModel({
  parties,
  withheldChambers,
  facets,
}: PartyBrowserData): PartyBrowserModel {
  const countries = indexTable<PartyBrowserModel["countries"][number]>();
  const chambers = indexTable<PartyBrowserModel["chambers"][number]>();
  const sources = indexTable<PartyBrowserModel["sources"][number]>();
  // One verdict for the chart, the table, its order, its filter, and every count.
  const { drawn, leftOut } = positionVerdicts(parties);
  const groupRows = parties.filter(({ partyName }) => isGroupRow(partyName)).length;
  return {
    parties: parties.map((party) => ({
      id: party.id,
      name: party.partyName,
      seats: party.seatCount,
      share:
        party.seatShare === null ? null : Number(party.seatShare.toFixed(6)),
      ...(party.coalitionStatus === "not_recorded" ? null : { coalition: party.coalitionStatus }),
      chamber: chambers.index({
        name: party.chamber,
        country: countries.index(party.country),
        seatsSource: party.seatsSource
          ? sources.index(party.seatsSource)
          : null,
      }),
      ...(isGroupRow(party.partyName) ? { group: true as const } : null),
      ...(party.position && leftOut.has(party.id) ? { leftOut: { reason: leftOut.get(party.id)!, codedYear: party.position.codedYear } } : null),
      position: party.position && !leftOut.has(party.id)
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
    facets: {
      chambers: facets.chambers,
      totalSeats: facets.totalSeats,
      chambersWithGovernment: facets.chambersWithGovernment,
      partyRows: parties.length - groupRows,
      groupRows,
      placedParties: drawn,
      chambersWithoutSource: chambers.values.filter(({ seatsSource }) => seatsSource === null).length,
    },
    withheldChambers: withheldChambers.map((chamber) => ({
      ...chamber,
      country: chamber.country.name,
    })),
  };
}

/** The table and compass rows; rows of one country share one object. */
export function browserPartyRows(model: PartyBrowserModel): BrowserPartyRow[] {
  return model.parties.map((party) => {
    const chamber = model.chambers[party.chamber];
    return {
      id: party.id,
      partyName: party.name,
      seatCount: party.seats,
      seatShare: party.share,
      coalitionStatus: party.coalition ?? "not_recorded",
      country: model.countries[chamber.country],
      chamber: chamber.name,
      seatsSource:
        chamber.seatsSource === null
          ? null
          : model.sources[chamber.seatsSource],
      group: party.group ?? false,
      leftOut: party.leftOut,
      position: party.position && {
        ...party.position,
        source: model.sources[party.position.source],
      },
    };
  });
}
