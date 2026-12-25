"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { Button } from "@/components/editorial/Button";
import {
  constitutionReaderPath,
  DEFAULT_MAX_SLUGS,
} from "@/lib/constitution/slugs";
import { useComparedCountries } from "./use-compared-countries";
import type { IndexedConstitutionCountry } from "@/lib/db/queries-constitution-index";

interface ConstitutionCountryBarProps {
  /** The full alphabetical list of indexed constitutions (for the popover). */
  countries: IndexedConstitutionCountry[];
  /** Selected slugs in order (primary/reading first). */
  selectedSlugs: string[];
}

interface ComparedCountriesProps {
  countries: IndexedConstitutionCountry[];
  /** The country being read. */
  primarySlug: string;
}

/** " · compared with Chile, Peru" beside the page title. */
export function ComparedCountryNames({
  countries,
  primarySlug,
}: ComparedCountriesProps) {
  const slugs = useMemo(() => countries.map((c) => c.slug), [countries]);
  const [, ...peers] = useComparedCountries(primarySlug, slugs);
  if (peers.length === 0) return null;
  const names = peers.map(
    (slug) => countries.find((c) => c.slug === slug)?.name ?? slug,
  );
  return <>{` · compared with ${names.join(", ")}`}</>;
}

/** The country bar for the peers named in the address. */
export function ComparedCountryBar({
  countries,
  primarySlug,
}: ComparedCountriesProps) {
  const slugs = useMemo(() => countries.map((c) => c.slug), [countries]);
  return (
    <ConstitutionCountryBar
      countries={countries}
      selectedSlugs={useComparedCountries(primarySlug, slugs)}
    />
  );
}

/**
 * Which constitutions are open: the one being read first, then the ones beside
 * it. Pressing one takes it away; if it was being read, the next takes its
 * place. The search adds another until there is no room for more.
 */
export function ConstitutionCountryBar({ countries, selectedSlugs }: ConstitutionCountryBarProps) {
  const router = useRouter();
  const options = useMemo(
    () =>
      countries.map(({ slug, name, iso2, iso3, year, yearUpdated }) => ({
        slug,
        name,
        iso2,
        iso3,
        status: (yearUpdated ?? year) ? { label: String(yearUpdated ?? year) } : null,
      })),
    [countries],
  );

  const select = (slugs: string[]) => {
    const path = constitutionReaderPath(slugs);
    // The same constitution stays on screen when only its peers change, so
    // update the address without requesting the page again.
    if (slugs[0] === selectedSlugs[0]) window.history.pushState(null, "", path);
    else router.push(path);
  };

  return (
    <div className="constitution-country-bar">
      {selectedSlugs.map((slug, index) => {
        const country = countries.find((entry) => entry.slug === slug);
        const name = country?.name ?? slug;
        return (
          <Button
            key={slug}
            size="sm"
            variant={index === 0 ? "primary" : "secondary"}
            aria-label={index === 0 ? `Remove ${name}, the one being read` : `Remove ${name}`}
            onClick={() => select(selectedSlugs.filter((other) => other !== slug))}
          >
            <CountryFlag iso2={country?.iso2 ?? null} size={16} decorative />
            {name}
            <X aria-hidden />
          </Button>
        );
      })}
      {selectedSlugs.length < DEFAULT_MAX_SLUGS ? (
        <CountrySearchCombobox
          countries={options}
          excludeSlugs={selectedSlugs}
          placeholder="Add a constitution to compare"
          ariaLabel="Add a constitution to compare"
          onSelect={({ slug }) => select([...selectedSlugs, slug])}
        />
      ) : null}
    </div>
  );
}
