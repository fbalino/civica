"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { CountryDirectory } from "@/components/country/CountryDirectory";
import { PageHeader } from "@/components/PageHeader";
import {
  AlmanacFilters,
  EMPTY_FILTER_STATE,
  countryMatchesFilters,
  totalActiveFilters,
  type FilterCategory,
  type FilterState,
} from "@/components/factbook/AlmanacFilters";
import { regimeMark } from "@/lib/country/regime-mark";
import { REGIONS, regionOf, type Region } from "@/lib/jurisdictions/regions";
import type { JurisdictionStatusLabel } from "@/lib/jurisdictions/status-presentation";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { Button } from "@/components/editorial/Button";
import { EmptyState } from "@/components/editorial/Notice";
import { Toggle } from "@/components/editorial/Toggle";

/** One country row as fed to the almanac. */
export interface FactbookAlmanacCountry {
  id: string | number;
  slug: string;
  name: string;
  iso2: string | null;
  iso3: string | null;
  capital: string | null;
  /** Raw DB continent (Asia, Africa, Europe, North America, South America, Oceania, ...). */
  continent: string | null;
  /** Phase F World Bank region — canonical human-readable string. */
  region?: string | null;
  /** Phase F World Bank income group — canonical human-readable string. */
  incomeGroup?: string | null;
  /** Phase F V-Dem Regimes of the World — canonical human-readable string. */
  regimeType?: string | null;
  status: JurisdictionStatusLabel;
}

/* ── URL <-> filter state ────────────────────────────────────────────────
   Filters sync to the query string so a filtered view is shareable and
   survives reload (finding #29). The hero region quick-filter uses `?region=`
   (a region in small letters); each advanced-filter category uses a repeated
   param whose values are the canonical human-readable strings (they contain
   commas, so repeated params — not comma-joined — is the safe encoding). */

/** States, or everything that is not one: territories, associated states, disputed and special areas. */
type Kind = "all" | "states" | "areas";
const KINDS: readonly { value: Kind; label: string }[] = [
  { value: "all", label: "All" },
  { value: "states", label: "Sovereign states" },
  { value: "areas", label: "Other areas" },
];
const isState = ({ status }: Pick<FactbookAlmanacCountry, "status">) => status.type === "sovereign_state";
const kindFromParams = (params: URLSearchParams): Kind => KINDS.find(({ value }) => value === params.get("kind"))?.value ?? "all";

/** Query-param name per advanced-filter category. */
const FILTER_PARAM: Record<FilterCategory, string> = {
  region: "f_region",
  income: "f_income",
  regime: "f_regime",
};
const FILTER_CATEGORIES: FilterCategory[] = [
  "region",
  "income",
  "regime",
];

/** Parse repeated `?region=` params into a Set (empty = all regions). */
function regionsFromParams(params: URLSearchParams): Set<Region> {
  const named = new Set(params.getAll("region"));
  return new Set(REGIONS.filter((region) => named.has(region.toLowerCase())));
}

/** Parse the repeated advanced-filter params into a FilterState. */
function filtersFromParams(params: URLSearchParams): FilterState {
  const next: FilterState = {
    region: new Set(params.getAll(FILTER_PARAM.region)),
    income: new Set(params.getAll(FILTER_PARAM.income)),
    regime: new Set(params.getAll(FILTER_PARAM.regime)),
  };
  return next;
}

/** Serialize regions + filters into a query string (stable order). */
function buildQuery(kind: Kind, regions: Set<Region>, filters: FilterState): string {
  const params = new URLSearchParams();
  if (kind !== "all") params.set("kind", kind);
  for (const region of REGIONS) {
    if (regions.has(region)) params.append("region", region.toLowerCase());
  }
  for (const cat of FILTER_CATEGORIES) {
    for (const value of filters[cat]) params.append(FILTER_PARAM[cat], value);
  }
  return params.toString();
}

export function FactbookAlmanac({
  countries,
  catalogAvailable,
  regimeYears,
}: {
  countries: ReadonlyArray<FactbookAlmanacCountry>;
  catalogAvailable: boolean;
  /** Which year V-Dem's classes describe: "2022 or the nearest year with data". */
  regimeYears: string;
}) {
  const router = useRouter();

  // SSR/static HTML renders the FULL unfiltered index (SEO: /country is a
  // statically-exported page and must ship all 253 entries in the HTML).
  // Shareable URL state is seeded CLIENT-SIDE from window.location on mount —
  // deliberately NOT useSearchParams(), which forces a Suspense/CSR bailout
  // that would put only a fallback into the static shell (broke `next build`).
  const [regions, setRegions] = useState<Set<Region>>(new Set());
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTER_STATE);
  const [kind, setKind] = useState<Kind>("all");

  // Seed once from the URL (deep links / reloads). Declared BEFORE the
  // write-back effect so mount ordering guarantees the seeded state never
  // rewrites the URL it came from (the write-back equality check no-ops).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if ([...params.keys()].length === 0) return;
    const seededRegions = regionsFromParams(params);
    const seededFilters = filtersFromParams(params);
    setKind(kindFromParams(params));
    if (seededRegions.size > 0) setRegions(seededRegions);
    if (totalActiveFilters(seededFilters) > 0) setFilters(seededFilters);
  }, []);

  // Write region/filter changes back to the URL (replace, no scroll jump, no
  // history spam). Skip the very first run so we don't rewrite the URL the
  // state was just seeded from.
  const didMount = useRef(false);
  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    const query = buildQuery(kind, regions, filters);
    const current = new URLSearchParams(window.location.search).toString();
    if (query === current) return;
    router.replace(query ? `?${query}` : "?", { scroll: false });
    // Intentionally exclude router from deps: this effect fires on
    // user-driven region/filter changes only, and reads the current URL
    // directly from window.location at fire time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, regions, filters]);

  const toggleFilter = useCallback(
    (category: FilterCategory, value: string) => {
      setFilters((prev) => {
        const nextSet = new Set(prev[category]);
        if (nextSet.has(value)) nextSet.delete(value);
        else nextSet.add(value);
        return { ...prev, [category]: nextSet };
      });
    },
    [],
  );

  const clearFilters = useCallback(() => setFilters(EMPTY_FILTER_STATE), []);

  const activeFilterCount = totalActiveFilters(filters);

  // Country list scoped to the active region quick-filter AND the advanced
  // filter bar. The hero region chip and the advanced filters both narrow
  // the same underlying set; they compose.
  const inRegion = useMemo(() => {
    const regionScoped = countries.filter(
      (c) =>
        (regions.size === 0 || REGIONS.some((region) => regions.has(region) && regionOf(c.continent) === region)) &&
        (kind === "all" || isState(c) === (kind === "states")),
    );
    if (activeFilterCount === 0) return regionScoped;
    return regionScoped.filter((c) =>
      countryMatchesFilters(
        {
          region: c.region ?? null,
          incomeGroup: c.incomeGroup ?? null,
          regimeType: c.regimeType ?? null,
        },
        filters,
      ),
    );
  }, [countries, kind, regions, filters, activeFilterCount]);
  const listed = useMemo(() => inRegion.map((country) => ({ ...country, classed: regimeMark(country.regimeType) })), [inRegion]);
  const states = countries.filter(isState).length;
  const narrowed = kind !== "all" || regions.size > 0 || activeFilterCount > 0;

  // Combobox options always search the full set (search ignores the chip).
  const searchOptions = useMemo(
    () =>
      countries.map((c) => ({
        slug: c.slug,
        name: c.name,
        iso2: c.iso2,
        iso3: c.iso3,
        capital: c.capital,
        status: c.status,
      })),
    [countries],
  );

  return (
    <div>
      <PageHeader
        titleId="factbook-hero-title"
        title="Countries and territories"
        description={
          <>
            {catalogAvailable ? `${states} sovereign states and ${countries.length - states} territories and other areas. ` : null}
            Each page covers how the place is governed, who leads it, its
            people, and its economy, with the sources.
          </>
        }
      >
        <CountrySearchCombobox
          countries={searchOptions}
          countryPathPrefix="/country"
          placeholder="Find a country or territory"
          ariaLabel="Search countries and areas"
        />
        <SegmentedControl ariaLabel="Kind of place" value={kind} options={KINDS} onChange={setKind} />
        <div className="almanac-tools">
          <div className="toggles" role="group" aria-label="Filter by region">
            <Toggle on={regions.size === 0} onClick={() => setRegions(new Set())}>All regions</Toggle>
            {REGIONS.map((region) => (
              <Toggle key={region} on={regions.has(region)} onClick={() => setRegions((prev) => new Set(REGIONS.filter((each) => prev.has(each) !== (each === region))))}>
                {region}
              </Toggle>
            ))}
          </div>
          {/* The other filters live with the region chips (owner direction). */}
          <AlmanacFilters filters={filters} onToggle={toggleFilter} onClear={clearFilters} />
        </div>
      </PageHeader>

      {/* ── Almanac index ── */}
      <div className="factbook-almanac">
        <div className="factbook-almanac-head">
          <h2 className="factbook-almanac-title" aria-live="polite">
            {!catalogAvailable
              ? "Countries and territories are temporarily unavailable."
              : narrowed
              ? `${inRegion.length} of ${countries.length} places`
              : `${countries.length} countries and territories, A to Z`}
          </h2>
        </div>

        {inRegion.length === 0 ? (
          activeFilterCount > 0 ? (
            <EmptyState
              title="No countries match these filters."
              action={
                <Button
                variant="secondary"
                size="sm"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
              }
            />
          ) : (
            <EmptyState title="No places match." />
          )
        ) : (
          <CountryDirectory
            countries={listed}
            hrefPrefix="/country"
            filtered={narrowed}
            classedBy="V-Dem"
            classedFor={regimeYears}
          />
        )}
        <p className="factbook-almanac-source">
          The marks show each country&rsquo;s regime class for {regimeYears} according to V-Dem (Varieties of Democracy), and the income groups are the World Bank&rsquo;s. Editions and terms are on
          the <Link href="/atlas#atlas-sources">world map</Link> page. Each territory or disputed area explains its status on its own
          page.
        </p>
      </div>
    </div>
  );
}
