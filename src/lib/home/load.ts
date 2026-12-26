import leaderRelease from "../../../data/leaders-directory-release.v1.json";
import type { Chamber } from "@/components/charts/power/chamber";
import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { loadAtlasLayerData } from "@/lib/atlas/load-atlas-data";
import type { AtlasLayerData } from "@/lib/atlas/types";
import { getAllChamberCompositions, type LoadedChamberComposition } from "@/lib/db/queries-chamber-composition";
import { chambersOfLegislature } from "@/lib/country/chambers";
import { getElectionOutlooks } from "@/lib/db/queries-election-outlook";
import { getQualifiedElections } from "@/lib/db/queries-elections";
import { getFactbookGovernmentTexts } from "@/lib/db/queries-factbook-government";
import { getLegislativeBodies } from "@/lib/db/queries-government-bodies";
import { getAllJurisdictions } from "@/lib/db/queries-jurisdictions";
import { nextVotes, type NextVote, type YearVote } from "@/lib/elections/next-votes";
import { getCanonicalFactsForJurisdiction } from "@/lib/factbook/reconcile/api";
import { buildFactSourcePanel } from "@/lib/factbook/reconcile/fact-panel-model";
import { readFactbookSeats } from "@/lib/leaders/factbook-fields";
import { getHeadsLists } from "@/lib/factbook/heads-lists";
import { getWorldLeadersDirectory } from "@/lib/leaders/query";
import { seatSourceOf, toLegislatureChamber } from "@/lib/legislatures/chamber-view";
import { governmentStarts, newInOffice, officeRecords, topOffices, type GovernmentStarts, type NewInOffice, type OfficeRecord, type TopOffice } from "./officeholders";

/** One country from each of V-Dem's four classes, on four continents. */
const BRIEF_COUNTRIES = ["germany", "mexico", "zimbabwe", "china"] as const;
/** The worked example of sources that differ. */
const EXAMPLE = { slug: "uruguay", factKey: "population_total" } as const;

export interface HomeState {
  id: string;
  slug: string;
  iso3: string;
  name: string;
  /** V-Dem's class, as published. */
  regime: string | null;
  income: string | null;
}

export interface CountryBrief {
  country: HomeState;
  offices: TopOffice[];
  /**
   * The only chamber, or the lower one. `source` is null when the record names
   * nobody for its seats by party: then they are not shown, and the number of
   * seats is the Factbook's own, where it has one.
   */
  chamber: { reading: Chamber; source: { id: string; retrievedAt: string | null } | null; factbook: ReturnType<typeof readFactbookSeats> } | null;
  nextVote: NextVote<HomeState> | null;
}

export interface HomeData {
  states: HomeState[];
  layers: AtlasLayerData["sources"];
  /** Null when Civica holds one record or none for the example. */
  example: { country: HomeState; panel: FactSourcePanel } | null;
  briefs: CountryBrief[];
  governments: GovernmentStarts;
  newInOffice: (NewInOffice & { regime: string | null })[];
  /** The day the officeholder records were read. */
  leadersReadAt: string;
  votes: { dated: NextVote<HomeState>[]; yearOnly: YearVote<HomeState>[]; until: number };
  wikidataElectionsReadAt: string | null;
  /** The day the records that say how long a term is were read. */
  termsReadAt: string | null;
}

async function briefOf(country: HomeState, leaders: readonly OfficeRecord[], nextVote: NextVote<HomeState> | null, factbookSeats: string | null, compositions: ReadonlyMap<string, LoadedChamberComposition>): Promise<CountryBrief> {
  const bodies = await getLegislativeBodies(country.id);
  const body = bodies.find(({ chamberType }) => chamberType === "lower") ?? (bodies.length === 1 ? bodies[0] : undefined);
  const chamber = body && toLegislatureChamber(body, compositions.get(body.id), "lower");
  const source = chamber && seatSourceOf(chamber);
  // The country page's own reading of the same rows.
  const [reading] = chamber ? chambersOfLegislature({ lower: chamber, upper: null }) : [];
  return {
    country,
    offices: topOffices(leaders, country.id),
    nextVote,
    chamber: reading ? { reading, source: source ? { id: source.id, retrievedAt: source.retrievedAt } : null, factbook: readFactbookSeats(factbookSeats) } : null,
  };
}

/** Everything the home page shows, from the live records. `today` is "2026-12-25". */
export async function loadHome(today: string): Promise<HomeData> {
  const [jurisdictions, layerData, leaderRows, elections, factbookTexts, headsLists] = await Promise.all([
    getAllJurisdictions(),
    loadAtlasLayerData(),
    // The same switch as /leaders: a roster held back there is not shown here.
    leaderRelease.publicationStatus === "ready" ? getWorldLeadersDirectory() : [],
    getQualifiedElections(),
    getFactbookGovernmentTexts(),
    getHeadsLists(),
  ]);
  const states = jurisdictions.flatMap(({ id, slug, iso3, name }): HomeState[] => {
    if (!iso3) return [];
    const values = layerData.values[iso3.toLowerCase()];
    return [{ id, slug, iso3, name, regime: values?.regimeType ?? null, income: values?.incomeGroup ?? null }];
  });
  const byId = new Map(states.map((state) => [state.id, state]));
  const bySlug = new Map(states.map((state) => [state.slug, state]));

  const outlooks = await getElectionOutlooks({ rows: elections, today });
  const votes = nextVotes(states, outlooks, today);
  const briefly = BRIEF_COUNTRIES.flatMap((slug) => bySlug.get(slug) ?? []);
  const compositions = await getAllChamberCompositions({ ids: briefly.map(({ id }) => id), elections, outlooks });
  const leaders = officeRecords(leaderRows, factbookTexts, today, headsLists);
  const until = Number(today.slice(0, 4)) + 1;

  const exampleCountry = bySlug.get(EXAMPLE.slug);
  const example = exampleCountry && (await getCanonicalFactsForJurisdiction(exampleCountry.id, [EXAMPLE.factKey]))[EXAMPLE.factKey];
  const panel = example?.canonical ? buildFactSourcePanel(EXAMPLE.factKey, example) : null;

  return {
    states,
    layers: layerData.sources,
    example: exampleCountry && panel && panel.rows.length > 1 ? { country: exampleCountry, panel } : null,
    briefs: await Promise.all(briefly.map((country) => briefOf(country, leaders, votes.next.get(country.id) ?? null, factbookTexts.get(country.id)?.seats ?? null, compositions))),
    governments: governmentStarts(leaders),
    newInOffice: newInOffice(leaders, { today, count: 8 }).map((entry) => ({ ...entry, regime: byId.get(entry.country.id)?.regime ?? null })),
    leadersReadAt: leaderRows.map(({ sourceRetrievedAt }) => sourceRetrievedAt).sort().at(-1)?.slice(0, 10) ?? today,
    votes: {
      dated: votes.dated.filter(({ year }) => year <= until),
      yearOnly: votes.yearOnly.filter(({ year }) => year === until),
      until,
    },
    wikidataElectionsReadAt: elections.find(({ audit }) => audit.evidence.sourceId === "wikidata")?.audit.evidence.retrievedAt ?? null,
    termsReadAt: elections.find(({ audit }) => audit.temporalClass === "projection_due")?.audit.evidence.retrievedAt ?? null,
  };
}
