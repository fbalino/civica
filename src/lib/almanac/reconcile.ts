import type { Entry } from "./read";

/**
 * Which printed values are the same fact as one Civica reconciles between
 * publishers. The row then leads with the figure Civica shows and keeps the
 * Factbook's own beside it. A run of years is matched as a whole.
 */
const SAME_FACT: readonly (readonly [entry: string, field: RegExp, factKey: string])[] = [
  ["area", /^total\s*$/i, "area_total_km2"],
  ["coastline", /^$/, "coastline"],
  ["irrigated land", /^$/, "irrigated_land_km2"],
  ["land use", /^agricultural land$/i, "agricultural_land_pct"],
  ["land use", /^forest$/i, "forest_area_pct"],
  ["population", /^(?:total)?$/i, "population_total"],
  ["population growth rate", /^$/, "population_growth_rate"],
  ["birth rate", /^$/, "birth_rate"],
  ["death rate", /^$/, "death_rate"],
  ["total fertility rate", /^$/, "fertility_rate"],
  ["life expectancy at birth", /^total/i, "life_expectancy_years"],
  ["infant mortality rate", /^total$/i, "infant_mortality_per_1000"],
  ["maternal mortality ratio", /^$/, "maternal_mortality_per_100000"],
  ["literacy", /^total/i, "literacy_rate"],
  ["median age", /^total$/i, "median_age"],
  ["urbanization", /^urban population$/i, "urbanization_rate"],
  ["health expenditure", /% of gdp/i, "health_expenditure_pct_gdp"],
  ["education expenditure", /% gdp/i, "government_education_expenditure_pct_gdp"],
  ["languages", /^languages$/i, "official_languages"],
  ["capital", /^name$/i, "capital"],
  ["budget", /^revenues$/i, "budget_revenue"],
  ["budget", /^expenditures$/i, "budget_expenditure"],
  ["gdp (official exchange rate)", /^$/, "gdp_nominal_usd_billions"],
  ["exchange rates", /^currency$/i, "currency_code"],
  ["electricity access", /total population/i, "electricity_access"],
  ["internet users", /^percent/i, "internet_users_pct"],
  ["carbon dioxide emissions", /^total/i, "co2_emissions_total_mt"],
  ["real gdp (purchasing power parity)", /\d{4}$/, "gdp_ppp_usd_billions"],
  ["real gdp per capita", /\d{4}$/, "gdp_per_capita_usd"],
  ["real gdp growth rate", /\d{4}$/, "gdp_real_growth_rate"],
  ["inflation rate (consumer prices)", /\d{4}$/, "inflation_rate"],
  ["public debt", /\d{4}$/, "public_debt_pct_gdp"],
  ["unemployment rate", /\d{4}$/, "unemployment_rate_pct"],
  ["current account balance", /\d{4}$/, "current_account_balance_usd"],
  ["exports", /\d{4}$/, "exports_goods_services_usd"],
  ["imports", /\d{4}$/, "imports_goods_services_usd"],
  ["military expenditures", /\d{4}$/, "military_expenditure_pct_gdp"],
];

/** A second reconciled measure that belongs beside a row, with the words that tell them apart. */
export const ALSO_SHOWN: Readonly<Record<string, { factKey: string; label: string }>> = {
  "public debt": { factKey: "public_debt_psnd_pct_gdp", label: "Public sector net debt, without public sector banks" },
};

/** Every fact key the Almanac may show, for one read of the resolver. */
export const ALMANAC_FACT_KEYS: readonly string[] = [
  ...new Set([...SAME_FACT.map(([, , factKey]) => factKey), ...Object.values(ALSO_SHOWN).map(({ factKey }) => factKey)]),
];

const yearOf = (field: string) => Number(field.match(/\d{4}$/)?.[0] ?? 0);

/** Marks the values that are reconciled facts. In a run of years only the latest one is. */
export function withFactKeys(entries: readonly Entry[]): Entry[] {
  return entries.map((entry) => {
    const matches = SAME_FACT.filter(([name]) => name === entry.name);
    if (matches.length === 0) return entry;
    const latest = Math.max(...entry.leaves.map(({ field }) => yearOf(field)));
    return {
      ...entry,
      leaves: entry.leaves.map((leaf) => {
        const match = leaf.note ? undefined : matches.find(([, field]) => field.test(leaf.field) && (yearOf(leaf.field) === 0 || yearOf(leaf.field) === latest));
        return match ? { ...leaf, factKey: match[2] } : leaf;
      }),
    };
  });
}
