import { formatChartDate } from "@/lib/charts";
import directory from "@/lib/jurisdictions/directory.generated.json";
import excerpt from "./fixtures/charts.json";

export const CAPTURED = formatChartDate(excerpt.captured.date);

/** A fixed excerpt of values already public on the site; see `captured`. */
export const DATA = excerpt;

/** The states a world figure counts, from the site's own directory. */
export const STATES = { count: directory.rows.filter(({ statusType }) => statusType === "sovereign_state").length, name: "sovereign states" };

export const WGI_RANGE = [-2.5, 2.5] as const;

export const ruleOfLaw = excerpt.ruleOfLaw.map(({ slug, name, years, y2024 }) => ({
  slug,
  name,
  years: years.map(([year, value]) => ({ year, value })),
  y2024: { value: y2024[0], low: y2024[1], high: y2024[2] },
}));

export const WgiSource = (
  <>
    Source: <a href="https://www.worldbank.org/en/publication/worldwide-governance-indicators">World Bank, Worldwide Governance Indicators</a>,
    Rule of Law estimate. CC BY 4.0. Excerpt captured {CAPTURED}.
  </>
);

export const FactbookSource = (
  <>
    Source: <a href="https://www.cia.gov/the-world-factbook/">CIA World Factbook</a>, January 2026 archive. Public domain.
    Excerpt captured {CAPTURED}.
  </>
);
