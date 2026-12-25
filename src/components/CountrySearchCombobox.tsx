"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { CountryFlag } from "@/components/CountryFlag";
import { Button } from "@/components/editorial/Button";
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
  iso2?: string | null;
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
   * serialized into the page. Pass a list only for a page-specific subset: a
   * name and the last part of its address are enough, and the directory adds
   * the flag, the capital, and the kind of place when it is there.
   */
  countries?: ReadonlyArray<CountrySearchOption>;
  /** Countries to leave out of the results (already chosen elsewhere). */
  excludeSlugs?: readonly string[];
  /** Directory universe when `countries` is omitted. Defaults to "all". */
  directoryScope?: DirectoryScope;
  placeholder?: string;
  ariaLabel?: string;
  countryPathPrefix?: string;
  hrefForCountry?: (country: CountrySearchOption) => string;
  /** What to do with the choice, where it stays on this page: a map, a chart, or a table. Otherwise it opens the country. */
  onSelect?: (country: CountrySearchOption) => void;
  autoFocus?: boolean;
  className?: string;
  /** The field itself, for a page that returns the reader to it. */
  fieldRef?: RefObject<HTMLInputElement | null>;
}

/** The list opens over the field when there is more room there: under a map, the end of the window is near. */
function useRoomForResults(ref: RefObject<HTMLElement | null>, open: boolean, count: number) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || !open) return;
    const place = () => {
      const { top, bottom } = root.getBoundingClientRect();
      const below = (window.visualViewport?.height ?? window.innerHeight) - bottom;
      const needed = root.querySelector<HTMLElement>(".country-search__results")?.offsetHeight ?? 0;
      root.toggleAttribute("data-above", needed > below && top > below);
    };
    place();
    window.visualViewport?.addEventListener("resize", place);
    return () => window.visualViewport?.removeEventListener("resize", place);
  }, [ref, open, count]);
}

export function CountrySearchCombobox({
  countries: explicitCountries,
  excludeSlugs,
  directoryScope = "all",
  placeholder = "Search countries...",
  ariaLabel = "Search countries",
  countryPathPrefix = "/country",
  hrefForCountry,
  onSelect,
  autoFocus = false,
  className,
  fieldRef,
}: CountrySearchComboboxProps) {
  const router = useRouter();
  const resultsId = useId();
  const ownRef = useRef<HTMLInputElement>(null);
  const inputRef = fieldRef ?? ownRef;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  // The reader waits for the directory: to open the best match, after Enter, or only to see the list.
  const [waiting, setWaiting] = useState<"open" | "list" | null>(null);
  const directory = useJurisdictionDirectory(explicitCountries ? "all" : directoryScope);
  const countries = useMemo((): ReadonlyArray<CountrySearchOption> => {
    if (!explicitCountries) return directory.countries;
    const known = new Map(directory.countries.map((country) => [country.slug, country]));
    return explicitCountries.map((country) => {
      const entry = known.get(country.slug);
      return entry
        ? { ...country, iso2: country.iso2 ?? entry.iso2, iso3: country.iso3 ?? entry.iso3, capital: country.capital ?? entry.capital, status: country.status ?? entry.status }
        : country;
    });
  }, [explicitCountries, directory.countries]);
  // A list of the page's own answers at once, whatever becomes of the directory.
  const status = explicitCountries ? "ready" : directory.status;
  const loadDirectory = directory.load;

  const filtered = useMemo(
    () =>
      filterCountryOptions(
        excludeSlugs?.length
          ? countries.filter((country) => !excludeSlugs.includes(country.slug))
          : countries,
        query,
      ),
    [countries, excludeSlugs, query],
  );
  // The shared directory can arrive (or the list shrink) after a key press;
  // always read the selection through the clamp so Enter acts on a real row.
  const activeIdx = clampSelectedIndex(selectedIdx, filtered.length);
  const listOpen = open && filtered.length > 0;
  const rootRef = useRef<HTMLDivElement>(null);
  useRoomForResults(rootRef, open, filtered.length);
  const asking = open && query.trim() !== "";
  // Without the directory an empty result is no answer: it has not come yet, or it failed.
  const noMatches = asking && status === "ready" && filtered.length === 0;
  const failed = asking && status === "failed";
  // After a failure Enter is not answered late: the reader has been told, and may have moved on.
  if (waiting && status === "failed") setWaiting(null);
  const optionId = (index: number) => `${resultsId}-${index}`;

  useEffect(() => {
    if (!autoFocus) return;
    inputRef.current?.focus();
    loadDirectory();
  }, [autoFocus, inputRef, loadDirectory]);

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
          : `${countryPathPrefix.replace(/\/$/, "")}/${country.slug}`,
      );
    },
    [countryPathPrefix, hrefForCountry, onSelect, router],
  );

  const best = filtered[activeIdx];
  useEffect(() => {
    if (!waiting || status !== "ready") return;
    const answer = setTimeout(() => {
      setWaiting(null);
      if (waiting === "open" && best) selectCountry(best);
    });
    return () => clearTimeout(answer);
  }, [waiting, status, best, selectCountry]);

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
    } else if (event.key === "Enter" && query.trim() !== "" && status !== "ready") {
      event.preventDefault();
      setWaiting("open");
      directory.ask();
    } else if (event.key === "Escape" && (listOpen || noMatches || failed)) {
      // The first Escape closes only this list: it keeps the typed text and
      // does not reach a surrounding dialog such as the full-screen menu.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div
      ref={rootRef}
      className={className ? `country-search ${className}` : "country-search"}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setOpen(false);
        setWaiting(null);
      }}
    >
      <div
        className="search-field"
        onPointerEnter={loadDirectory}
        onClick={() => {
          inputRef.current?.focus();
          setOpen(true);
        }}
      >
        <Search aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          placeholder={placeholder}
          onChange={(event) => {
            setQuery(event.target.value);
            setWaiting(null);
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
      </div>

      {/* Mounted with the open field so the message is a change inside an
          existing live region, which screen readers announce. */}
      {open ? (
        <div role="status">
          {noMatches || failed || waiting ? (
            <div className="country-search__results country-search__empty">
              {noMatches ? (
                "No country matches"
              ) : failed ? (
                <>
                  <p>The list of countries could not be loaded.</p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      // The button leaves with the message.
                      inputRef.current?.focus();
                      setWaiting("list");
                      directory.ask();
                    }}
                  >
                    Try again
                  </Button>
                </>
              ) : (
                "Loading the list of countries"
              )}
            </div>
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
                <CountryFlag iso2={country.iso2 ?? null} size={20} decorative />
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
