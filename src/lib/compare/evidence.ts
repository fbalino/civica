import type { Measure } from "@/components/charts/distribution/IntervalRows";
import type { getGovernanceEvidence } from "@/lib/db/queries-governance-evidence";
import { EVIDENCE_MEASURES, evidenceValue, type EvidenceMeasure } from "@/lib/governance-evidence/measures";
import type { ComparedPlace } from "./compared";

export type CountryEvidence = Awaited<ReturnType<typeof getGovernanceEvidence>>;

export interface ComparedMeasure extends EvidenceMeasure {
  estimates: Measure["estimates"];
  year: number;
  /** For the provenance mark: the newest edition read. */
  retrievedAt: string | null;
}

/** Each measure with one estimate for every country, in the order they were chosen. */
export function comparedMeasures(countries: readonly ComparedPlace[], evidence: readonly CountryEvidence[]): ComparedMeasure[] {
  const year = evidence.find((entry) => entry)?.year;
  if (year === undefined) return [];
  return EVIDENCE_MEASURES.map((measure) => {
    const rows = countries.map(({ slug }) => evidence.find((entry) => entry?.country.slug === slug)?.rows.find((row) => `${row.sourceId}:${row.indicatorId}` === measure.id));
    return {
      ...measure,
      year,
      retrievedAt: rows.find((row) => row?.lastSyncAt)?.lastSyncAt ?? null,
      estimates: countries.map((country, index) => {
        const row = rows[index];
        const own = row && evidenceValue(country, row);
        return {
          id: country.slug,
          label: country.name,
          href: `/governance-evidence/${country.slug}`,
          color: country.color,
          value: own?.value ?? null,
          ...(own?.interval ? { interval: own.interval } : null),
          ...(own ? null : { absence: row?.missingReason?.replace(/\.$/, "") ?? `${measure.publisher} gives no figure` }),
        };
      }),
    };
  });
}

/**
 * On how many measures the published intervals keep every pair of countries
 * apart. Only a measure with an interval for each of them can say.
 */
export function measuresApart(measures: readonly Pick<ComparedMeasure, "estimates">[]): { apart: number; of: number } {
  const told = measures.flatMap(({ estimates }) => {
    const intervals = estimates.flatMap(({ interval }) => (interval ? [interval] : []));
    return intervals.length === estimates.length && intervals.length > 1 ? [intervals] : [];
  });
  const separate = told.filter((intervals) => {
    const ordered = [...intervals].sort((a, b) => a.low - b.low);
    return ordered.every(({ low }, index) => index === 0 || low > Math.max(...ordered.slice(0, index).map(({ high }) => high)));
  });
  return { apart: separate.length, of: told.length };
}

export function evidenceFinding(countries: readonly ComparedPlace[], measures: readonly ComparedMeasure[]): string {
  const { apart, of } = measuresApart(measures);
  if (of === 0) return "Five measures, each on its publisher’s own scale";
  const who = countries.length === 2 ? `${countries[0].name} and ${countries[1].name}` : `all ${countries.length === 3 ? "three" : countries.length}`;
  return apart === 0
    ? `No measure tells ${who} apart: the published intervals overlap`
    : `${apart} of ${of} measures tell${apart === 1 ? "s" : ""} ${who} apart`;
}
