import { REGIONS, type Region } from "@/lib/jurisdictions/regions";
import type { FilterCategory, FilterState } from "./AlmanacFilters";

export type AlmanacKind = "all" | "states" | "areas";

export const ALMANAC_KINDS: readonly { value: AlmanacKind; label: string }[] = [
  { value: "all", label: "All" },
  { value: "states", label: "Sovereign states" },
  { value: "areas", label: "Other areas" },
];

const FILTER_PARAM: Record<FilterCategory, string> = {
  region: "f_region",
  income: "f_income",
  regime: "f_regime",
};
const FILTER_CATEGORIES: FilterCategory[] = ["region", "income", "regime"];

const kindFromParams = (params: URLSearchParams): AlmanacKind =>
  ALMANAC_KINDS.find(({ value }) => value === params.get("kind"))?.value ?? "all";

function regionsFromParams(params: URLSearchParams): Set<Region> {
  const named = new Set(params.getAll("region"));
  return new Set(REGIONS.filter((region) => named.has(region.toLowerCase())));
}

function filtersFromParams(params: URLSearchParams): FilterState {
  return {
    region: new Set(params.getAll(FILTER_PARAM.region)),
    income: new Set(params.getAll(FILTER_PARAM.income)),
    regime: new Set(params.getAll(FILTER_PARAM.regime)),
  };
}

export function readAlmanacUrlState(search: string): {
  kind: AlmanacKind;
  regions: Set<Region>;
  filters: FilterState;
} {
  const params = new URLSearchParams(search);
  return {
    kind: kindFromParams(params),
    regions: regionsFromParams(params),
    filters: filtersFromParams(params),
  };
}

/** Serialize kind + regions + filters into a query string (stable order). */
export function buildAlmanacQuery(
  kind: AlmanacKind,
  regions: Set<Region>,
  filters: FilterState,
): string {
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

/** Target URL for `router.replace`, leaving no dangling `?` when filters are empty. */
export function almanacUrlTarget(
  pathname: string,
  hash: string,
  query: string,
): string {
  return `${pathname}${query ? `?${query}` : ""}${hash}`;
}
