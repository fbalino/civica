import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { possessive } from "@/lib/factbook/reconcile/reader-language";
import { capital } from "@/lib/text/case";

/**
 * Widely known sovereign states across regions, checked in order when picking
 * the homepage's worked example of publisher disagreement.
 */
export const EXAMPLE_CANDIDATE_SLUGS = [
  "india",
  "united-states",
  "brazil",
  "japan",
  "germany",
  "united-kingdom",
  "france",
  "mexico",
  "indonesia",
  "nigeria",
  "italy",
  "canada",
  "spain",
  "south-korea",
  "australia",
  "argentina",
] as const;

export const EXAMPLE_FACT_KEY = "population_total" as const;

/** A gap smaller than this reads like rounding; a wider one than the cap is usually a unit mismatch. */
const MIN_VISIBLE_GAP_PCT = 0.5;
const MAX_PLAUSIBLE_GAP_PCT = 25;

/** Parses a spread label such as "1.9%" into its numeric percentage, or null when not a percentage. */
export function spreadPercent(panel: FactSourcePanel): number | null {
  const { spread } = panel.comparison;
  if (spread.kind !== "apart" || !spread.amount) return null;
  const match = spread.amount.match(/^(\d+(?:\.\d+)?)%$/);
  return match ? Number(match[1]) : null;
}

/**
 * Picks one real multi-source comparison for the homepage by a written rule:
 *   1. Prefer widely known states with at least three publisher records whose
 *      same-year measurements differ by 0.5% to 25% — large enough to see on
 *      the chart without being a broken outlier. Among those, choose the
 *      clearest visible gap (ties follow `EXAMPLE_CANDIDATE_SLUGS`).
 *   2. Otherwise pick the first candidate with differing same-year records.
 *   3. Otherwise pick the first candidate with at least two publisher records.
 */
export function pickDisagreementExample<T extends { slug: string }>(
  candidates: readonly { country: T; panel: FactSourcePanel }[],
): { country: T; panel: FactSourcePanel } | null {
  const rank = new Map<string, number>(EXAMPLE_CANDIDATE_SLUGS.map((slug, i) => [slug, i]));
  const orderOf = (slug: string) => rank.get(slug) ?? EXAMPLE_CANDIDATE_SLUGS.length;

  const eligible = candidates
    .filter(({ panel }) => panel.rows.length >= 2)
    .sort((a, b) => orderOf(a.country.slug) - orderOf(b.country.slug));

  const visible = eligible
    .map((item) => ({ item, gap: spreadPercent(item.panel) }))
    .filter(
      ({ item, gap }) =>
        item.panel.rows.length >= 3 &&
        item.panel.comparison.differs &&
        gap !== null &&
        gap >= MIN_VISIBLE_GAP_PCT &&
        gap <= MAX_PLAUSIBLE_GAP_PCT,
    )
    .sort((a, b) => (b.gap ?? 0) - (a.gap ?? 0) || orderOf(a.item.country.slug) - orderOf(b.item.country.slug));

  if (visible.length > 0) return visible[0].item;

  const differing = eligible.find(({ panel }) => panel.comparison.differs);
  if (differing) return differing;

  return eligible[0] ?? null;
}

/**
 * Names the country and fact inside a standalone disagreement headline so it
 * reads clearly outside a country page:
 *   "The two figures printed for 2025 are 3.4% apart"
 * → "Two publishers’ figures for Italy’s population in 2025 are 3.4% apart"
 */
export function namedDisagreementHeadline(panel: FactSourcePanel, countryName: string): string {
  const { finding, title } = panel.comparison;
  const match = finding.match(/^The (\w+) figures printed for (\d{4}) are (.+)$/i);
  if (match) {
    const [, countWord, year, rest] = match;
    return `${capital(countWord)} publishers’ figures for ${possessive(countryName)} ${title.toLowerCase()} in ${year} are ${rest}`;
  }
  return finding;
}

/** Returns a panel copy whose finding names the country and fact for standalone display. */
export function withNamedFinding(panel: FactSourcePanel, countryName: string): FactSourcePanel {
  return {
    ...panel,
    comparison: {
      ...panel.comparison,
      finding: namedDisagreementHeadline(panel, countryName),
    },
  };
}
