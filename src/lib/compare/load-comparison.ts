import { cache } from "react";

import { getConditionsForJurisdictions } from "@/lib/db/queries-conditions";
import { NO_ELECTIONS } from "@/lib/country/elections";
import { getFactbookGovernmentTexts } from "@/lib/db/queries-factbook-government";
import { getElectionOutlooks } from "@/lib/db/queries-election-outlook";
import { getQualifiedElections } from "@/lib/db/queries-elections";
import { getAllChamberCompositions } from "@/lib/db/queries-chamber-composition";
import { getGovernmentStructure } from "@/lib/db/queries-government";
import { getLegislativeBodies } from "@/lib/db/queries-government-bodies";
import { getGovernanceEvidence } from "@/lib/db/queries-governance-evidence";
import { getIndicatorHistoryForCountry } from "@/lib/db/queries-indicators";
import { getJurisdictionsBySlugs } from "@/lib/db/queries-jurisdictions";
import { getInternationalMemberships } from "@/lib/db/queries-organizations";
import { getAllSources } from "@/lib/db/queries-sources";
import { getHeadsLists } from "@/lib/factbook/heads-lists";
import { getCanonicalFactsForJurisdictions } from "@/lib/factbook/reconcile/api";
import {
  captureAtlasSurfaceQuery,
  type AtlasSurfaceQueryState,
} from "@/lib/atlas/surface-query-state";

export const COMPARE_MAX_COUNTRIES = 3;
export const COMPARE_MIN_COUNTRIES = 2;

export const OVERVIEW_FACT_KEYS = [
  "population_total",
  "gdp_ppp_usd_billions",
  "area_total_km2",
  "capital",
  "official_languages",
  "currency_code",
  "gdp_per_capita_usd",
  "life_expectancy_years",
  "median_age",
];

const readCountries = cache(async (slugKey: string) => {
  const slugs = JSON.parse(slugKey) as string[];
  const rows = await getJurisdictionsBySlugs(slugs);
  return slugs.flatMap((slug) => rows.filter((row) => row.slug === slug));
});

/**
 * The compared countries in request order; an unknown slug is dropped. The
 * page metadata and the page body share one read.
 */
export function getComparedCountries(slugs: readonly string[]) {
  return readCountries(JSON.stringify(slugs));
}

export type ComparedCountry = Awaited<
  ReturnType<typeof getComparedCountries>
>[number];

/** Reconciled overview facts, keyed by jurisdiction id and fact key. */
export function getComparisonFacts(countries: readonly ComparedCountry[]) {
  return section("canonical overview facts", () =>
    getCanonicalFactsForJurisdictions(
      countries.map((country) => country.id),
      OVERVIEW_FACT_KEYS,
    ),
  );
}

/** Read one section; a failure is logged and stays visible as an outage. */
async function section<T>(
  name: string,
  read: () => Promise<T>,
): Promise<AtlasSurfaceQueryState<T>> {
  return captureAtlasSurfaceQuery(async () => {
    try {
      return await read();
    } catch (error) {
      console.error(`[/compare] ${name} read failed`, error);
      throw error;
    }
  });
}

/**
 * Every section of the comparison, read together. Per-country results are in
 * the order of `countries`.
 */
export async function loadComparison(countries: readonly ComparedCountry[]) {
  const ids = countries.map((country) => country.id);
  const each = <T>(read: (country: ComparedCountry) => Promise<T>) =>
    Promise.all(countries.map(read));

  // Shared batched reads for elections, outlooks, and chambers. Each section
  // awaits them inside its own `section()` wrapper so a failure stays scoped.
  const bodiesByCountryPromise = each((country) => getLegislativeBodies(country.id));
  const allBodiesPromise = bodiesByCountryPromise.then((lists) => lists.flat());
  const electionRowsPromise = getQualifiedElections({ jurisdictionIds: ids });
  const outlooksPromise = getElectionOutlooks({
    ids,
    places: countries,
    bodies: allBodiesPromise,
    rows: electionRowsPromise,
  });
  // Attach no-op handlers so a shared rejection never becomes unhandled while
  // each section records its own outage.
  bodiesByCountryPromise.catch(() => {});
  allBodiesPromise.catch(() => {});
  electionRowsPromise.catch(() => {});
  outlooksPromise.catch(() => {});

  const [
    facts,
    governanceEvidence,
    governmentStructures,
    chambers,
    elections,
    memberships,
    indicatorHistories,
    conditions,
    sources,
  ] = await Promise.all([
    getComparisonFacts(countries),
    section("governance evidence", () =>
      each((country) => getGovernanceEvidence(country.slug)),
    ),
    section("overview", () =>
      Promise.all([each((country) => getGovernmentStructure(country.id)), getFactbookGovernmentTexts(ids), getHeadsLists(countries.map(({ slug }) => slug))]).then(([structures, texts, lists]) =>
        structures.map((structure, i) => ({ ...structure, factbook: texts.get(ids[i])?.government ?? null, headsList: lists.get(countries[i].slug) ?? null })),
      ),
    ),
    section("chambers", async () => {
      const [bodiesByCountry, compositions] = await Promise.all([
        bodiesByCountryPromise,
        getAllChamberCompositions({
          ids,
          bodies: allBodiesPromise,
          elections: electionRowsPromise,
          outlooks: outlooksPromise,
        }),
      ]);
      return bodiesByCountry.map((bodies) =>
        bodies.map((body) => ({ body, composition: compositions.get(body.id) })),
      );
    }),
    section("elections", async () => {
      const [rows, outlooks] = await Promise.all([electionRowsPromise, outlooksPromise]);
      const byCountry = Map.groupBy(rows, (row) => row.election.jurisdictionId);
      return ids.map((id) => ({ rows: byCountry.get(id) ?? [], outlook: outlooks.get(id) ?? NO_ELECTIONS }));
    }),
    section("international memberships", () =>
      getInternationalMemberships(countries),
    ),
    section("longitudinal indicators", () =>
      each((country) => getIndicatorHistoryForCountry(country.slug)),
    ),
    section("Conditions", () => getConditionsForJurisdictions(ids)),
    section("source freshness", getAllSources),
  ]);

  return {
    facts,
    governanceEvidence,
    governmentStructures,
    chambers,
    elections,
    memberships,
    indicatorHistories,
    conditions,
    sources,
  };
}

export type Comparison = Awaited<ReturnType<typeof loadComparison>>;
