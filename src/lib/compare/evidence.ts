import type { Measure } from "@/components/charts/distribution/MeasureRows";
import type { getGovernanceEvidence } from "@/lib/db/queries-governance-evidence";
import { EVIDENCE_MEASURES, evidenceAbsence, evidenceValue, type EvidenceMeasure } from "@/lib/governance-evidence/measures";
import { joinWords } from "@/lib/charts/words";
import type { ComparedPlace } from "./compared";

export type CountryEvidence = Awaited<ReturnType<typeof getGovernanceEvidence>>;

export interface ComparedMeasure extends EvidenceMeasure {
  estimates: Measure["estimates"];
  year: number;
  /** For the provenance mark: the newest edition read. */
  retrievedAt: string | null;
}

export interface EvidenceGaps {
  /** Not in the edition: it covers sovereign states only. */
  outside: ComparedPlace[];
  /** In the edition, and no publisher has a figure. */
  without: ComparedPlace[];
}

const entryOf = ({ slug }: ComparedPlace, evidence: readonly CountryEvidence[]) => evidence.find((entry) => entry?.country.slug === slug);

/** Countries that have no figure at all, which is said once instead of measure by measure. */
export function evidenceGaps(countries: readonly ComparedPlace[], evidence: readonly CountryEvidence[]): EvidenceGaps {
  return {
    outside: countries.filter((country) => !entryOf(country, evidence)),
    without: countries.filter((country) => entryOf(country, evidence)?.rows.every(({ value }) => value === null)),
  };
}

/** The same in sentences, one for each reason. */
export function gapSentences({ outside, without }: EvidenceGaps): string[] {
  const names = (places: readonly ComparedPlace[]) => joinWords(places.map(({ name }) => name));
  return [
    ...(outside.length > 0 ? [`This evidence edition covers sovereign states only, so ${names(outside)} ${outside.length === 1 ? "is" : "are"} not in it.`] : []),
    ...(without.length > 0 ? [`None of the publishers has a figure for ${names(without)} in this edition.`] : []),
  ];
}

/** Each measure with one estimate for every country that has any, in the order they were chosen. */
export function comparedMeasures(countries: readonly ComparedPlace[], evidence: readonly CountryEvidence[]): ComparedMeasure[] {
  const year = evidence.find((entry) => entry)?.year;
  const { outside, without } = evidenceGaps(countries, evidence);
  const covered = countries.filter((country) => !outside.includes(country) && !without.includes(country));
  if (year === undefined || covered.length === 0) return [];
  return EVIDENCE_MEASURES.map((measure) => {
    const rows = covered.map((country) => entryOf(country, evidence)?.rows.find((row) => `${row.sourceId}:${row.indicatorId}` === measure.id));
    return {
      ...measure,
      year,
      retrievedAt: rows.find((row) => row?.lastSyncAt)?.lastSyncAt ?? null,
      estimates: covered.map((country, index) => {
        const row = rows[index];
        const own = row && evidenceValue(country, row);
        return {
          id: country.slug,
          label: country.name,
          href: `/governance-evidence/${country.slug}`,
          color: country.color,
          value: own?.value ?? null,
          ...(own?.interval ? { interval: own.interval } : null),
          ...(own ? null : { absence: evidenceAbsence(measure, year, row?.missingReason) }),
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

export function evidenceFinding(compared: readonly ComparedPlace[], measures: readonly ComparedMeasure[]): string {
  const { apart, of } = measuresApart(measures);
  const countries = compared.filter(({ slug }) => measures[0]?.estimates.some(({ id }) => id === slug));
  if (of === 0) return "Five measures, each on its publisher’s own scale";
  const who = countries.length === 2 ? `${countries[0].name} and ${countries[1].name}` : `all ${countries.length === 3 ? "three" : countries.length}`;
  // Freedom House publishes no interval, so the count is never of all five.
  if (of === 1) return `The one measure with an interval ${apart === 1 ? "tells" : "does not tell"} ${who} apart`;
  return `${apart === 0 ? "None" : apart} of the ${of} measures with an interval tell${apart > 1 ? "" : "s"} ${who} apart`;
}
