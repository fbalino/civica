import type { CountrySearchOption } from "@/components/CountrySearchCombobox";
import {
  ReaderSidebar,
  type ReaderSidebarItem,
} from "@/components/editorial/ReaderSidebar";

export type FactbookSidebarItem = ReaderSidebarItem;

interface FactbookSidebarProps {
  items: ReadonlyArray<FactbookSidebarItem>;
  /**
   * Optional in-sidebar country search, for standalone reader pages. Country
   * pages have the one in the header.
   */
  countries?: ReadonlyArray<CountrySearchOption>;
}

export function FactbookSidebar({ items, countries }: FactbookSidebarProps) {
  return (
    <ReaderSidebar
      items={items}
      countries={countries}
      countryPathPrefix="/country"
      searchAriaLabel="Jump to a country"
      className="factbook-sidebar"
    />
  );
}
