/**
 * What Civica holds about one country, by subject: how many kinds of fact are
 * on record, how many rest on more than one source, and how many on two
 * producers that do not draw on each other. Read from the resolver, so all
 * three are counted at the same moment. It grades the record, not the country.
 */
import { buildFactEvidenceSummary } from "@/lib/factbook/reconcile/fact-evidence-summary";
import { getFactKey, type FactCategory } from "@/lib/factbook/reconcile/fact-keys";
import type { ResolverOutput } from "@/lib/factbook/reconcile/types";

const SUBJECTS: readonly (readonly [FactCategory, string, string?])[] = [
  ["identity", "Name and identity", "Identity"],
  ["geography", "Geography"],
  ["demographics", "People"],
  ["society", "Health and education", "Society"],
  ["economy", "Economy"],
  ["energy", "Energy"],
  ["environment", "Environment"],
  ["communications", "Communications", "Media"],
  ["transport", "Transport"],
  ["military", "Military"],
  ["government", "Government"],
];

export const COVERAGE_FIELDS = [
  { id: "held", label: "On record" },
  { id: "several", label: "Several sources" },
  { id: "independent", label: "Two producers" },
] as const;

export interface CoverageGroup {
  id: string;
  label: string;
  short?: string;
  size: number;
  held: Record<(typeof COVERAGE_FIELDS)[number]["id"], number>;
}

/** `factKeys` are the kinds of fact Civica holds for at least one country: the most a country could have. */
export function coverageGroups(factKeys: readonly string[], facts: Readonly<Record<string, ResolverOutput>>, iso3: string | null): CoverageGroup[] {
  return SUBJECTS.flatMap(([category, label, short]) => {
    const keys = factKeys.filter((key) => getFactKey(key)?.category === category);
    if (keys.length === 0) return [];
    const read = keys.flatMap((key) => (facts[key]?.canonical ? [buildFactEvidenceSummary(facts[key], iso3)] : []));
    return [
      {
        id: category,
        label,
        short,
        size: keys.length,
        held: {
          held: read.length,
          several: read.filter(({ sourceRecordCount }) => sourceRecordCount > 1).length,
          independent: read.filter(({ verifiedFamilyCount }) => verifiedFamilyCount > 1).length,
        },
      },
    ];
  });
}

export const coverageTotals = (groups: readonly CoverageGroup[]) => ({
  size: groups.reduce((sum, { size }) => sum + size, 0),
  held: groups.reduce((sum, { held }) => sum + held.held, 0),
  several: groups.reduce((sum, { held }) => sum + held.several, 0),
  independent: groups.reduce((sum, { held }) => sum + held.independent, 0),
});
