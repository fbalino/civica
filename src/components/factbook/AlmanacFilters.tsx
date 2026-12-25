"use client";

import { Button } from "@/components/editorial/Button";
import { MultiSelect } from "@/components/editorial/MultiSelect";
import { Toggle } from "@/components/editorial/Toggle";
import { X } from "lucide-react";

/* ── Filter model ───────────────────────────────────────────────────────
   Four advanced-filter categories layered over the region quick-filter that
   already lives in the hero. Each category filters the almanac list by a
   Phase F peer-grouping canonical fact (region / income group / regime).
   Logic is AND across categories, OR within a
   category (a country matches if it satisfies at least one selected value
   in every active category). All values are the human-readable canonical
   strings written by Phase F — no snake_case slugs. */

/** A category the user can filter by. */
export type FilterCategory = "region" | "income" | "regime";

/** The selected values per category (empty set = category inactive). */
export type FilterState = Record<FilterCategory, Set<string>>;

export const EMPTY_FILTER_STATE: FilterState = {
  region: new Set(),
  income: new Set(),
  regime: new Set(),
};

interface FilterOption {
  /** Canonical value stored on the country row (the match key). */
  value: string;
  /** Reader-facing label. */
  label: string;
}

interface FilterGroupDef {
  category: FilterCategory;
  /** Small-caps group label. */
  legend: string;
  options: FilterOption[];
}

/* World Bank income group — canonical sentence-case labels. */
const INCOME_OPTIONS: FilterOption[] = [
  { value: "Low income", label: "Low income" },
  { value: "Lower middle income", label: "Lower middle income" },
  { value: "Upper middle income", label: "Upper middle income" },
  { value: "High income", label: "High income" },
];

/* V-Dem Regimes of the World — canonical Title Case labels. */
const REGIME_OPTIONS: FilterOption[] = [
  { value: "Closed Autocracy", label: "Closed Autocracy" },
  { value: "Electoral Autocracy", label: "Electoral Autocracy" },
  { value: "Electoral Democracy", label: "Electoral Democracy" },
  { value: "Liberal Democracy", label: "Liberal Democracy" },
];

/* The hero's multi-select region chips are the region filter; the WB-region
   dropdown was a near-duplicate lens and is intentionally NOT rendered (the
   'region' FilterCategory stays in the model for URL compat). */
const FILTER_GROUPS: FilterGroupDef[] = [
  { category: "income", legend: "Income group", options: INCOME_OPTIONS },
  { category: "regime", legend: "Regime type", options: REGIME_OPTIONS },
];

/** True when a country satisfies the active filters (AND across categories,
 *  OR within a category). A country with a `null` value for an active
 *  category never matches that category — it's filtered out. */
export function countryMatchesFilters(
  country: {
    region: string | null;
    incomeGroup: string | null;
    regimeType: string | null;
  },
  filters: FilterState,
): boolean {
  if (filters.region.size > 0 && !(country.region && filters.region.has(country.region)))
    return false;
  if (
    filters.income.size > 0 &&
    !(country.incomeGroup && filters.income.has(country.incomeGroup))
  )
    return false;
  if (
    filters.regime.size > 0 &&
    !(country.regimeType && filters.regime.has(country.regimeType))
  )
    return false;
  return true;
}

export function totalActiveFilters(filters: FilterState): number {
  return (
    filters.region.size +
    filters.income.size +
    filters.regime.size
  );
}

export function AlmanacFilters({
  filters,
  onToggle,
  onClear,
}: {
  filters: FilterState;
  /** Toggle one value in one category. */
  onToggle: (category: FilterCategory, value: string) => void;
  onClear: () => void;
}) {
  // Active selections flattened (category order) for the removable-pill row.
  const activePills = FILTER_GROUPS.flatMap((group) =>
    group.options
      .filter((opt) => filters[group.category].has(opt.value))
      .map((opt) => ({ ...opt, category: group.category })),
  );

  return (
    <section className="almanac-filters" aria-label="Filter countries">
      <div className="almanac-filters__bar">
        {FILTER_GROUPS.map((group) => (
          <MultiSelect
            key={group.category}
            label={group.legend}
            options={group.options}
            selected={filters[group.category]}
            onToggle={(value) => onToggle(group.category, value)}
          />
        ))}
      </div>

      {activePills.length > 0 && (
        <div className="almanac-filters__pills">
          {activePills.map((pill) => (
            <Toggle
              key={`${pill.category}:${pill.value}`}
              on
              aria-label={`Remove ${pill.label} filter`}
              onClick={() => onToggle(pill.category, pill.value)}
            >
              {pill.label}
              <X aria-hidden />
            </Toggle>
          ))}
          <Button
            variant="text"
            className="almanac-filters__clear"
            onClick={onClear}
          >
            Clear all
          </Button>
        </div>
      )}
    </section>
  );
}
