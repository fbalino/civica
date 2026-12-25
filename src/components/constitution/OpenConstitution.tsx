"use client";

import { CountrySearchCombobox, type CountrySearchOption } from "@/components/CountrySearchCombobox";
import { constitutionReaderPath } from "@/lib/constitution/slugs";

const readerOf = ({ slug }: CountrySearchOption) => constitutionReaderPath([slug]);

/**
 * The country search, leading to a country's constitution. It searches the
 * shared directory, so the page does not carry a second list of countries,
 * only the few to leave out.
 */
export function OpenConstitution({ without }: { /** Countries whose text Civica does not have. */ without: readonly string[] }) {
  return <CountrySearchCombobox excludeSlugs={without} hrefForCountry={readerOf} placeholder="Open a country’s constitution" ariaLabel="Search constitutions" />;
}
