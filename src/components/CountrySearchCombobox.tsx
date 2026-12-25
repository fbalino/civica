"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { CountryFlag } from "@/components/CountryFlag";
import {
  clampSelectedIndex,
  filterCountryOptions,
  nextSelectedIndex,
} from "@/components/country-search-model";
import {
  useJurisdictionDirectory,
  type DirectoryScope,
} from "@/lib/jurisdictions/use-jurisdiction-directory";

export interface CountrySearchOption {
  slug: string;
  name: string;
  iso2: string | null;
  iso3?: string | null;
  capital?: string | null;
  /** Only the display label is required here — callers with a full
   * `JurisdictionStatusPresentation` can pass it as-is, but root-layout
   * surfaces ship just `{ label }` from the checked directory artifact. */
  status?: { label: string } | null;
}

interface CountrySearchComboboxProps {
  /**
   * Explicit options. Omit to search the shared site-wide jurisdiction
   * directory, which is fetched once (lazily, on first use) and never
   * serialized into the page. Pass a list only for a page-specific subset.
   */
  countries?: ReadonlyArray<CountrySearchOption>;
  /** Directory universe when `countries` is omitted. Defaults to "all". */
  directoryScope?: DirectoryScope;
  placeholder?: string;
  ariaLabel?: string;
  countryPathPrefix?: string;
  /** Navigate to `countryPathPrefix?{countryQueryParam}=slug` instead of a path segment. */
  countryQueryParam?: string;
  hrefForCountry?: (country: CountrySearchOption) => string;
  onSelect?: (country: CountrySearchOption) => void;
  autoFocus?: boolean;
  compact?: boolean;
  showShortcut?: boolean;
  enableShortcut?: boolean;
  /** Optional trailing sliders/filter affordance (component spec §4). */
  showFilterIcon?: boolean;
  className?: string;
}

export function CountrySearchCombobox({
  countries: explicitCountries,
  directoryScope = "all",
  placeholder = "Search countries...",
  ariaLabel = "Search countries",
  countryPathPrefix = "/country",
  countryQueryParam,
  hrefForCountry,
  onSelect,
  autoFocus = false,
  compact = false,
  showShortcut = false,
  enableShortcut = false,
  showFilterIcon = false,
  className,
}: CountrySearchComboboxProps) {
  const router = useRouter();
  const resultsId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const directory = useJurisdictionDirectory(
    directoryScope,
    explicitCountries === undefined,
  );
  const countries: ReadonlyArray<CountrySearchOption> =
    explicitCountries ?? directory.countries;
  const loadDirectory = directory.load;

  const filtered = useMemo(
    () => filterCountryOptions(countries, query),
    [countries, query],
  );
  // The shared directory can arrive (or the list shrink) after a key press;
  // always read the selection through the clamp so Enter acts on a real row.
  const activeIdx = clampSelectedIndex(selectedIdx, filtered.length);
  const listOpen = open && filtered.length > 0;
  // An empty `countries` means the directory is still loading, not "no match".
  const noMatches =
    open && query.trim() !== "" && countries.length > 0 && filtered.length === 0;
  const optionId = (index: number) => `${resultsId}-${index}`;

  useEffect(() => {
    if (!autoFocus) return;
    inputRef.current?.focus();
    loadDirectory();
  }, [autoFocus, loadDirectory]);

  useEffect(() => {
    if (!enableShortcut) return;

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (
        event.key.toLowerCase() !== "k" ||
        (!event.metaKey && !event.ctrlKey)
      ) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
      setOpen(true);
      loadDirectory();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [enableShortcut, loadDirectory]);

  const selectCountry = useCallback(
    (country: CountrySearchOption) => {
      setOpen(false);
      setQuery("");
      if (onSelect) {
        onSelect(country);
        return;
      }
      router.push(
        hrefForCountry
          ? hrefForCountry(country)
          : countryQueryParam
            ? `${countryPathPrefix}?${new URLSearchParams({ [countryQueryParam]: country.slug })}`
            : `${countryPathPrefix.replace(/\/$/, "")}/${country.slug}`,
      );
    },
    [countryPathPrefix, countryQueryParam, hrefForCountry, onSelect, router],
  );

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setSelectedIdx((idx) => nextSelectedIndex(idx, 1, filtered.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setSelectedIdx((idx) => nextSelectedIndex(idx, -1, filtered.length));
    } else if (event.key === "Enter" && listOpen) {
      event.preventDefault();
      selectCountry(filtered[activeIdx]);
    } else if (event.key === "Escape" && (listOpen || noMatches)) {
      // The first Escape closes only this list: it keeps the typed text and
      // does not reach a surrounding dialog such as the full-screen menu.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div
      className={[
        "country-search",
        compact ? "country-search--compact" : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div
        className="country-search__field"
        onPointerEnter={loadDirectory}
        onClick={() => {
          inputRef.current?.focus();
          setOpen(true);
        }}
      >
        <Search className="country-search__icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          placeholder={placeholder}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelectedIdx(0);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
            loadDirectory();
          }}
          onKeyDown={handleKeyDown}
          role="combobox"
          aria-expanded={listOpen}
          aria-controls={listOpen ? resultsId : undefined}
          aria-activedescendant={listOpen ? optionId(activeIdx) : undefined}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          autoComplete="off"
        />
        {showShortcut ? (
          <kbd className="country-search__shortcut">⌘K</kbd>
        ) : null}
        {showFilterIcon ? (
          <SlidersHorizontal
            className="country-search__filter-icon"
            aria-hidden="true"
          />
        ) : null}
      </div>

      {/* Mounted with the open field so the message is a change inside an
          existing live region, which screen readers announce. */}
      {open ? (
        <div role="status">
          {noMatches ? (
            <p className="country-search__results country-search__empty">
              No country matches
            </p>
          ) : null}
        </div>
      ) : null}

      {listOpen ? (
        <div
          id={resultsId}
          className="country-search__results"
          role="listbox"
          aria-label="Country results"
        >
          {filtered.map((country, index) => (
            <button
              key={country.slug}
              id={optionId(index)}
              type="button"
              role="option"
              // Focus stays in the input; the active option is announced
              // through aria-activedescendant.
              tabIndex={-1}
              aria-selected={index === activeIdx}
              className={`country-search__result${
                index === activeIdx ? " is-selected" : ""
              }`}
              onMouseEnter={() => setSelectedIdx(index)}
              // Keep focus in the input, or the blur would close the list
              // before the click lands.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectCountry(country)}
            >
              <span className="country-search__flag" aria-hidden="true">
                <CountryFlag iso2={country.iso2} size={20} decorative />
              </span>
              <span className="country-search__result-main">
                <span className="country-search__result-name">
                  {country.name}
                </span>
                <span className="country-search__result-meta">
                  {[country.status?.label, country.capital, country.iso3]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
