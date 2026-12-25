/**
 * The facts the reconciliation page explains its rules with, as Civica held
 * them when the page was built. The page also keeps eight worked examples frozen at the first
 * vintage; each fact here points to the frozen example of the same fact, and
 * the two are never mixed. Nothing here says which source wins: the resolver
 * does, and the comparison prints its reason. Five are enough to show the
 * rules at work; each adds about 12 kB to the page.
 */
import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { getJurisdictionsBySlugs } from "@/lib/db/queries-jurisdictions";
import { getCanonicalFactsForJurisdictions } from "./api";
import { buildFactSourcePanel } from "./fact-panel-model";

export interface MethodExample {
  slug: string;
  place: string;
  factKey: string;
  /** What the fact is good for showing, whichever source is shown. */
  shows: string;
  /** Anchor of the frozen worked example about the same fact. */
  frozen: string;
}

export const METHOD_EXAMPLES: readonly MethodExample[] = [
  { slug: "united-kingdom", place: "United Kingdom", factKey: "inflation_rate", shows: "A national office beside international agencies", frozen: "example-uk-inflation" },
  { slug: "argentina", place: "Argentina", factKey: "inflation_rate", shows: "A swing so wide it could be an error", frozen: "example-argentina-inflation" },
  { slug: "united-states", place: "United States", factKey: "life_expectancy_years", shows: "The subject’s authority and the newest figure", frozen: "example-usa-life-expectancy" },
  { slug: "brazil", place: "Brazil", factKey: "gdp_real_growth_rate", shows: "Growth measured in different ways", frozen: "example-growth-methodology" },
  { slug: "marshall-islands", place: "Marshall Islands", factKey: "population_total", shows: "A dispute a reviewer settled", frozen: "example-marshall-islands" },
];

export interface LoadedMethodExample extends MethodExample {
  panel: FactSourcePanel;
}

/**
 * One read for every example, and the moment of it: the page is cached, so its
 * records have a date and are never "today's". A fact with no record is left out.
 */
export async function loadMethodExamples(): Promise<{ readAt: Date; examples: LoadedMethodExample[] }> {
  const readAt = new Date();
  const places = await getJurisdictionsBySlugs([...new Set(METHOD_EXAMPLES.map(({ slug }) => slug))]);
  const idBySlug = new Map(places.map(({ id, slug }) => [slug, id]));
  const facts = await getCanonicalFactsForJurisdictions([...idBySlug.values()], [...new Set(METHOD_EXAMPLES.map(({ factKey }) => factKey))]);
  const examples = METHOD_EXAMPLES.flatMap((example) => {
    const output = facts[idBySlug.get(example.slug) ?? ""]?.[example.factKey];
    return output && output.all.length > 0 ? [{ ...example, panel: buildFactSourcePanel(example.factKey, output) }] : [];
  });
  return { readAt, examples };
}
