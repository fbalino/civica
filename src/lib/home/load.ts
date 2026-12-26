import leaderRelease from "../../../data/leaders-directory-release.v1.json";
import type { Chamber } from "@/components/charts/power/chamber";
import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { loadAtlasLayerData } from "@/lib/atlas/load-atlas-data";
import type { AtlasLayerData } from "@/lib/atlas/types";
import { getAllPosts } from "@/lib/blog";
import { chambersOfLegislature } from "@/lib/country/chambers";
import { getAllChamberCompositions } from "@/lib/db/queries-chamber-composition";
import { getIndexedConstitutionCountries } from "@/lib/db/queries-constitution-index";
import { getElectionOutlooks } from "@/lib/db/queries-election-outlook";
import { getQualifiedElections } from "@/lib/db/queries-elections";
import { getFactbookGovernmentTexts } from "@/lib/db/queries-factbook-government";
import { getLegislativeBodies } from "@/lib/db/queries-government-bodies";
import { getAllJurisdictions } from "@/lib/db/queries-jurisdictions";
import { nextVotes, type NextVote, type YearVote } from "@/lib/elections/next-votes";
import { getHeadsLists } from "@/lib/factbook/heads-lists";
import { getCanonicalFactsForJurisdictions } from "@/lib/factbook/reconcile/api";
import { buildFactSourcePanel } from "@/lib/factbook/reconcile/fact-panel-model";
import { getWorldLeadersDirectory } from "@/lib/leaders/query";
import { seatSourceOf, toLegislatureChamber } from "@/lib/legislatures/chamber-view";
import {
  countStatesByRegion,
  EXAMPLE_CANDIDATE_SLUGS,
  EXAMPLE_FACT_KEY,
  groupConstitutionEras,
  pickDisagreementExample,
  type ConstitutionEraCounts,
  type RegionCount,
} from "./example-rule";
import { newInOffice, officeRecords, type NewInOffice } from "./officeholders";

/** Countries shown in the compact "Compare countries" preview bar. */
const COMPARE_SLUGS = ["brazil", "japan", "germany"] as const;
/** Countries shown in the compact "Rankings and living conditions" preview bar. */
const CONDITIONS_SLUGS = ["japan", "brazil", "nigeria"] as const;
/** Sample country whose lower chamber illustrates the Legislature part of a country page. */
const SPECIMEN_SLUG = "germany" as const;

export interface HomeState {
  id: string;
  slug: string;
  iso3: string;
  name: string;
  /** V-Dem's class, as published. */
  regime: string | null;
  income: string | null;
}

export interface FactBarRow {
  slug: string;
  name: string;
  value: number;
  display: string;
  year: number | null;
  sourceId: string;
  publisher: string;
  retrievedAt: string | null;
}

export interface SpecimenChamber {
  country: Pick<HomeState, "slug" | "name">;
  reading: Chamber;
  source: { id: string; retrievedAt: string | null } | null;
}

export interface RecordPreview {
  slug: string;
  title: string;
  date: string;
}

export interface HomeData {
  states: HomeState[];
  regions: RegionCount[];
  layers: AtlasLayerData["sources"];
  /** Real multi-source comparison chosen by `pickDisagreementExample`. */
  example: { country: HomeState; panel: FactSourcePanel } | null;
  /** Real reconciled population figures for the Compare preview. */
  compareSample: FactBarRow[];
  /** Real reconciled life-expectancy figures for the Rankings & Conditions preview. */
  conditionsSample: FactBarRow[];
  /** Real enactment-era breakdown of indexed constitutions. */
  constitutions: ConstitutionEraCounts;
  /** One live lower chamber shown inside "What is on a country page". */
  specimenChamber: SpecimenChamber | null;
  newInOffice: (NewInOffice & { regime: string | null })[];
  /** The day the officeholder records were read. */
  leadersReadAt: string;
  votes: { dated: NextVote<HomeState>[]; yearOnly: YearVote<HomeState>[]; until: number };
  wikidataElectionsReadAt: string | null;
  /** The day the records that say how long a term is were read. */
  termsReadAt: string | null;
  /** Latest published essays from The Record. */
  recordPosts: RecordPreview[];
}

function readCanonicalBarRow(
  country: HomeState,
  panel: FactSourcePanel | null,
): FactBarRow | null {
  if (!panel) return null;
  const shown = panel.rows.find((row) => row.role === "shown");
  if (!shown || shown.number === null) return null;
  return {
    slug: country.slug,
    name: country.name,
    value: shown.number,
    display: shown.display,
    year: shown.year,
    sourceId: shown.sourceId,
    publisher: shown.publisher,
    retrievedAt: panel.canonicalRetrievedAt,
  };
}

/** Everything the home page shows, from the live records. `today` is "2026-12-25". */
export async function loadHome(today: string): Promise<HomeData> {
  const [jurisdictions, layerData, leaderRows, elections, factbookTexts, headsLists, indexedConstitutions] = await Promise.all([
    getAllJurisdictions(),
    loadAtlasLayerData(),
    // The same switch as /leaders: a roster held back there is not shown here.
    leaderRelease.publicationStatus === "ready" ? getWorldLeadersDirectory() : [],
    getQualifiedElections(),
    getFactbookGovernmentTexts(),
    getHeadsLists(),
    getIndexedConstitutionCountries(),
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
  const leaders = officeRecords(leaderRows, factbookTexts, today, headsLists);
  const until = Number(today.slice(0, 4)) + 1;

  // One batch read covers the disagreement candidates, the Compare sample, and the Conditions sample.
  const batchSlugs = [...new Set([...EXAMPLE_CANDIDATE_SLUGS, ...COMPARE_SLUGS, ...CONDITIONS_SLUGS])];
  const batchCountries = batchSlugs.flatMap((slug) => bySlug.get(slug) ?? []);
  const specimenCountry = bySlug.get(SPECIMEN_SLUG) ?? null;

  const [batchFacts, specimenBodies, specimenCompositions] = await Promise.all([
    getCanonicalFactsForJurisdictions(
      batchCountries.map(({ id }) => id),
      [EXAMPLE_FACT_KEY, "life_expectancy_years"],
    ),
    specimenCountry ? getLegislativeBodies(specimenCountry.id) : Promise.resolve([]),
    specimenCountry
      ? getAllChamberCompositions({ ids: [specimenCountry.id], elections, outlooks })
      : Promise.resolve(new Map()),
  ]);

  const panelOf = (country: HomeState | undefined, factKey: string): FactSourcePanel | null => {
    if (!country) return null;
    const output = batchFacts[country.id]?.[factKey];
    return output?.canonical ? buildFactSourcePanel(factKey, output) : null;
  };

  const exampleCandidates = EXAMPLE_CANDIDATE_SLUGS.flatMap((slug) => {
    const country = bySlug.get(slug);
    const panel = panelOf(country, EXAMPLE_FACT_KEY);
    return country && panel ? [{ country, panel }] : [];
  });
  const example = pickDisagreementExample(exampleCandidates);

  const compareSample = COMPARE_SLUGS.flatMap((slug) => {
    const country = bySlug.get(slug);
    const row = country ? readCanonicalBarRow(country, panelOf(country, EXAMPLE_FACT_KEY)) : null;
    return row ? [row] : [];
  });

  const conditionsSample = CONDITIONS_SLUGS.flatMap((slug) => {
    const country = bySlug.get(slug);
    const row = country ? readCanonicalBarRow(country, panelOf(country, "life_expectancy_years")) : null;
    return row ? [row] : [];
  });

  let specimenChamber: SpecimenChamber | null = null;
  if (specimenCountry && specimenBodies.length > 0) {
    const body = specimenBodies.find(({ chamberType }) => chamberType === "lower") ?? (specimenBodies.length === 1 ? specimenBodies[0] : undefined);
    const chamber = body && toLegislatureChamber(body, specimenCompositions.get(body.id), "lower");
    const source = chamber && seatSourceOf(chamber);
    const [reading] = chamber ? chambersOfLegislature({ lower: chamber, upper: null }) : [];
    if (reading && source) {
      specimenChamber = {
        country: { slug: specimenCountry.slug, name: specimenCountry.name },
        reading,
        source: { id: source.id, retrievedAt: source.retrievedAt },
      };
    }
  }

  const recordPosts = getAllPosts()
    .slice(0, 3)
    .map(({ slug, title, date }) => ({ slug, title, date }));

  return {
    states,
    regions: countStatesByRegion(jurisdictions),
    layers: layerData.sources,
    example,
    compareSample,
    conditionsSample,
    constitutions: groupConstitutionEras(indexedConstitutions),
    specimenChamber,
    newInOffice: newInOffice(leaders, { today, count: 6 }).map((entry) => ({
      ...entry,
      regime: byId.get(entry.country.id)?.regime ?? null,
    })),
    leadersReadAt: leaderRows.map(({ sourceRetrievedAt }) => sourceRetrievedAt).sort().at(-1)?.slice(0, 10) ?? today,
    votes: {
      dated: votes.dated.filter(({ year }) => year <= until),
      yearOnly: votes.yearOnly.filter(({ year }) => year === until),
      until,
    },
    wikidataElectionsReadAt: elections.find(({ audit }) => audit.evidence.sourceId === "wikidata")?.audit.evidence.retrievedAt ?? null,
    termsReadAt: elections.find(({ audit }) => audit.temporalClass === "projection_due")?.audit.evidence.retrievedAt ?? null,
    recordPosts,
  };
}
