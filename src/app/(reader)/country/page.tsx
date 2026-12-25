import type { Metadata } from "next";
import { getAlmanacFilterFacts } from "@/lib/db/queries-factbook";
import { getReferenceJurisdictionList } from "@/lib/db/queries-jurisdictions";
import {
  FactbookAlmanac,
  type FactbookAlmanacCountry,
} from "@/components/factbook/FactbookAlmanac";
import { regimeYearWords } from "@/lib/atlas/layer-edition";
import { readerName } from "@/lib/jurisdictions/reader-names";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import "@/app/styles/routes/countries.css";

// /country landing — a page heading with a
// centered typeahead + region quick-filter chips, over a dense alphabetical
// "almanac" index of every country. All layout/styling lives in the
// `.factbook-landing-*` classes in styles/shells.css.

export const metadata: Metadata = {
  title: "Countries and territories",
  description:
    "Every country and territory from A to Z, with its status. Each page covers how the place is governed, who leads it, its people, and its economy, with the sources.",
  alternates: { canonical: "https://civicaatlas.org/country" },
};

// Cached for a day; the daily operations.refresh-pages job re-renders it
// after the day's imports (PLT-033).
export const revalidate = 2592000;

export default async function CountryIndexPage() {
  let countries: FactbookAlmanacCountry[] = [];
  let catalogAvailable = false;
  let regimeYears = regimeYearWords({ upstreamVintageLabel: null });
  try {
    const [rows, { facts: filterFacts, regimeEdition }] = await Promise.all([
      getReferenceJurisdictionList(),
      getAlmanacFilterFacts(),
    ]);
    countries = rows.map((row) => {
      const facts = filterFacts[row.id];
      return {
        id: row.id,
        slug: row.slug,
        name: readerName(row.slug, row.name),
        iso2: row.iso2,
        iso3: row.iso3,
        capital: row.capital,
        continent: row.continent,
        // Phase F peer-grouping canonical facts (human-readable strings)
        // drive the advanced filter bar.
        region: facts?.region ?? null,
        incomeGroup: facts?.incomeGroup ?? null,
        regimeType: facts?.regimeType ?? null,
        status: row.status,
      };
    });
    regimeYears = regimeYearWords({ upstreamVintageLabel: regimeEdition });
    catalogAvailable = true;
  } catch (error) {
    // A failed read aborts the cached render (PLT-033). Without a configured
    // database, render the shell without claiming a zero-row atlas.
    rethrowDatabaseFailure(error);
  }

  // FactbookAlmanac seeds shareable region/filter URL state client-side from
  // window.location (NOT useSearchParams) so this route stays statically
  // exported with the full index in the HTML — no Suspense/CSR bailout.
  return (
    <FactbookAlmanac
      countries={countries}
      catalogAvailable={catalogAvailable}
      regimeYears={regimeYears}
    />
  );
}
