"use client";

import { CountrySearchCombobox, type CountrySearchOption } from "@/components/CountrySearchCombobox";
import { constitutionReaderPath } from "@/lib/constitution/slugs";

const readerOf = ({ slug }: CountrySearchOption) => constitutionReaderPath([slug]);

/** The country search, leading to a country's constitution. A page on the server cannot hand it that function. */
export function OpenConstitution({ countries }: { countries: readonly CountrySearchOption[] }) {
  return <CountrySearchCombobox countries={countries} hrefForCountry={readerOf} placeholder="Open a country’s constitution" ariaLabel="Search constitutions" />;
}
