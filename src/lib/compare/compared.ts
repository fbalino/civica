/**
 * The compared countries as every section of /compare shows them: one colour
 * each, in the order they were chosen.
 */
import { CHART_CATEGORICAL } from "@/lib/charts/palette";
import { joinWords } from "@/lib/charts/words";

export interface ComparedPlace {
  id: string;
  slug: string;
  name: string;
  iso2: string | null;
  iso3: string | null;
  color: string;
}

export const COMPARISON_COLORS = CHART_CATEGORICAL.slice(0, 3);

export const comparedPlace = (
  { id, slug, name, iso2, iso3 }: Omit<ComparedPlace, "color">,
  index: number,
): ComparedPlace => ({ id, slug, name, iso2, iso3, color: COMPARISON_COLORS[index] ?? COMPARISON_COLORS[0] });

export const comparePath = (slugs: readonly string[]): string =>
  slugs.length === 0 ? "/compare" : `/compare?${slugs.map((slug) => `c=${encodeURIComponent(slug)}`).join("&")}`;

export interface SuggestedComparison {
  slugs: readonly string[];
  /** Why the two belong together, in a few words. */
  why: string;
}

/** Real pairs for a reader who arrives without a question. */
export const SUGGESTED_COMPARISONS: readonly SuggestedComparison[] = [
  { slugs: ["uruguay", "argentina"], why: "Neighbors across the Río de la Plata" },
  { slugs: ["japan", "united-kingdom"], why: "Two parliaments under a monarch" },
  { slugs: ["germany", "france"], why: "One is led by a chancellor, the other by a president" },
  { slugs: ["united-states", "brazil"], why: "Two large federations with a president" },
  { slugs: ["india", "china"], why: "The two largest populations" },
  { slugs: ["norway", "sweden", "denmark"], why: "Three Scandinavian monarchies" },
];

/** Partners for a reader who has chosen one country: the pairs it stands in, then the best known. */
export function partnersFor(slug: string, count = 4): string[] {
  const paired = SUGGESTED_COMPARISONS.filter(({ slugs }) => slugs.includes(slug)).flatMap(({ slugs }) => slugs);
  const all = [...paired, ...SUGGESTED_COMPARISONS.flatMap(({ slugs }) => slugs)];
  return [...new Set(all)].filter((candidate) => candidate !== slug).slice(0, count);
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const article = (words: string) => (/^[aeio]|^u(?!ni)/i.test(words) ? "an" : "a");

/**
 * "Uruguay is a presidential republic, Germany a federal parliamentary
 * republic." Null unless a form is on record for every country.
 */
export function formsSentence(countries: readonly { name: string; form: string }[]): string | null {
  if (countries.length === 0 || countries.some(({ form }) => !form)) return null;
  const parts = countries.map(({ name, form }, index) => `${name}${index === 0 ? " is" : ""} ${article(form)} ${lowerFirst(form)}`);
  return `${joinWords(parts)}.`;
}
