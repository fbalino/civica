import leaderRelease from "../../../data/leaders-directory-release.v1.json";
import { chartDateInterval } from "@/lib/charts/dates";
import type { Chamber } from "@/components/charts/power/chamber";
import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { loadAtlasLayerData } from "@/lib/atlas/load-atlas-data";
import type { AtlasLayerData } from "@/lib/atlas/types";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { getChamberCompositions } from "@/lib/db/queries-chamber-composition";
import { getQualifiedElections } from "@/lib/db/queries-elections";
import { getFactbookGovernmentTexts } from "@/lib/db/queries-factbook-government";
import { getLegislativeBodies } from "@/lib/db/queries-government-bodies";
import { getAllJurisdictions } from "@/lib/db/queries-jurisdictions";
import { readFactbookSeats, readFactbookVotes, type FactbookVoteText } from "@/lib/elections/factbook-votes";
import { nextVotes, type NextVote, type YearVote } from "@/lib/elections/next-votes";
import { getCanonicalFactsForJurisdiction } from "@/lib/factbook/reconcile/api";
import { buildFactSourcePanel } from "@/lib/factbook/reconcile/fact-panel-model";
import { readerName } from "@/lib/jurisdictions/reader-names";
import { getWorldLeadersDirectory } from "@/lib/leaders/query";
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
   * The only chamber, or the lower one. `source` is null when the record does
   * not say where its seats come from: then only the Factbook's own count can
   * be shown, where it has one.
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

async function briefOf(country: HomeState, leaders: readonly OfficeRecord[], votes: readonly NextVote<HomeState>[], [single, lower]: FactbookVoteText["chambers"]): Promise<CountryBrief> {
  const [bodies, compositions] = await Promise.all([getLegislativeBodies(country.id), getChamberCompositions(country.id)]);
  const body = bodies.find(({ chamberType }) => chamberType === "lower") ?? (bodies.length === 1 ? bodies[0] : undefined);
  const composition = body && compositions.get(body.id);
  return {
    country,
    offices: topOffices(leaders, country.id),
    nextVote: votes.find((vote) => vote.country.id === country.id) ?? null,
    chamber:
      body && composition && composition.totalSeats > 0
        ? {
            reading: {
              id: body.id,
              name: body.name,
              total: composition.totalSeats,
              parties: composition.parties.map(({ id, partyName, seatCount }) => ({ id, name: partyName, seats: seatCount, remainder: /^others?\b/i.test(partyName) })),
              withheld: composition.status === "withheld" ? composition.reason : composition.status === "not_recorded" ? "Civica holds no party count for this chamber." : undefined,
            },
            source:
              composition.status !== "not_recorded" && composition.sourceRow?.sourceId
                ? { id: composition.sourceRow.sourceId, retrievedAt: composition.sourceRow.sourceRetrievedAt?.toISOString() ?? null }
                : null,
            factbook: readFactbookSeats(lower?.seats ?? single?.seats ?? null),
          }
        : null,
  };
}

/** Everything the home page shows, from the live records. `today` is "2026-12-25". */
export async function loadHome(today: string): Promise<HomeData> {
  const [jurisdictions, layerData, leaderRows, elections, factbookTexts] = await Promise.all([
    getAllJurisdictions(),
    loadAtlasLayerData(),
    // The same switch as /leaders: a roster held back there is not shown here.
    leaderRelease.publicationStatus === "ready" ? getWorldLeadersDirectory() : [],
    getQualifiedElections(),
    getFactbookGovernmentTexts(),
  ]);
  const states = jurisdictions.flatMap(({ id, slug, iso3, name }): HomeState[] => {
    if (!iso3) return [];
    const values = layerData.values[iso3.toLowerCase()];
    return [{ id, slug, iso3, name: readerName(slug, name), regime: values?.regimeType ?? null, income: values?.incomeGroup ?? null }];
  });
  const byId = new Map(states.map((state) => [state.id, state]));
  const bySlug = new Map(states.map((state) => [state.slug, state]));

  const votes = nextVotes({
    countries: states,
    factbook: new Map([...factbookTexts].map(([id, text]) => [id, readFactbookVotes(text)])),
    elections,
    factbookEdition: CIA_FACTBOOK_RETRIEVED_AT,
    today,
  });
  const leaders = officeRecords(leaderRows.map((row) => ({ ...row, jurisdictionName: readerName(row.jurisdictionSlug, row.jurisdictionName) })), factbookTexts);
  const until = Number(today.slice(0, 4)) + 1;

  const exampleCountry = bySlug.get(EXAMPLE.slug);
  const example = exampleCountry && (await getCanonicalFactsForJurisdiction(exampleCountry.id, [EXAMPLE.factKey]))[EXAMPLE.factKey];
  const panel = example?.canonical ? buildFactSourcePanel(EXAMPLE.factKey, example) : null;

  return {
    states,
    layers: layerData.sources,
    example: exampleCountry && panel && panel.rows.length > 1 ? { country: exampleCountry, panel } : null,
    briefs: await Promise.all(BRIEF_COUNTRIES.flatMap((slug) => bySlug.get(slug) ?? []).map((country) => briefOf(country, leaders, votes.dated, factbookTexts.get(country.id)?.chambers ?? []))),
    governments: governmentStarts(leaders),
    newInOffice: newInOffice(leaders, { today, count: 8 }).map((entry) => ({ ...entry, regime: byId.get(entry.country.id)?.regime ?? null })),
    leadersReadAt: leaderRows.map(({ sourceRetrievedAt }) => sourceRetrievedAt).sort().at(-1)?.slice(0, 10) ?? today,
    votes: {
      dated: votes.dated.filter(({ date }) => new Date(chartDateInterval(date).start).getUTCFullYear() <= until),
      yearOnly: votes.yearOnly.filter(({ year }) => year === until),
      until,
    },
    wikidataElectionsReadAt: elections.find(({ audit }) => audit.evidence.sourceId === "wikidata")?.audit.evidence.retrievedAt ?? null,
    termsReadAt: elections.find(({ audit }) => audit.temporalClass === "projection_due")?.audit.evidence.retrievedAt ?? null,
  };
}
