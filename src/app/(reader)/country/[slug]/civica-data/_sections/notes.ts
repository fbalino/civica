import type { getBillsForJurisdiction } from "@/lib/db/queries-bills";
import type { ConditionsPublicComponent } from "@/lib/conditions/public-release";
import type { GovernanceEvidenceRow } from "@/lib/ci/governance-evidence";
import type { ScoreRow } from "@/lib/ci/publisher-scores";
import type { MeasureSeries } from "@/lib/country/evidence";
import { editionInWords } from "@/lib/conditions/reader";
import { BILLS_SOURCE_LABELS } from "@/lib/bills/coverage";
import { readerReleaseLabel } from "@/lib/indicators/release-label";
import { createSourceNotes, type PublisherSource, type SourceNote } from "@/lib/provenance/source-notes";
import { capital } from "@/lib/text/case";
import { measurePublishers } from "../../_sections/notes";

/** Civica's own arithmetic on this page, each in a sentence. */
const CALCULATIONS = {
  median: "Civica worked out the medians. A median is the middle one of the states that have a figure.",
  held: "Civica counted its own records when this page was built.",
} as const;

type SeriesKey = keyof ReturnType<typeof measurePublishers>;
/**
 * One publisher can stand here with several editions: the figures of the
 * evidence release (`release-`), the row of the older frozen release
 * (`frozen-`), and the series over the years, by its own name.
 */
export type DataNoteKey = SeriesKey | keyof typeof CALCULATIONS | `release-${string}` | `frozen-${string}` | `conditions-${string}` | `bills-${string}` | "members";
export type DataCite = (...keys: readonly DataNoteKey[]) => SourceNote[];

const MEASURE_NAMES: Readonly<Record<string, string>> = {
  vdem: "V-Dem, Liberal Democracy Index",
  worldbank_wgi: "World Bank, Worldwide Governance Indicators",
  freedom_house: "Freedom House, Freedom in the World",
  transparency_intl: "Transparency International, Corruption Perceptions Index",
};
const CONDITIONS_NAMES: Readonly<Record<string, readonly [name: string, url: string]>> = {
  worldbank_economic: ["World Bank, World Development Indicators", "https://data.worldbank.org/"],
  global_peace_index: ["Institute for Economics & Peace, Global Peace Index", "https://www.visionofhumanity.org/maps/"],
};

/** The numbered notes of a country's data page. `readOn` gives the day this country's rows were last read from a source. */
export function dataNotes({ readOn, evidence, series, components, scores, bills, membersReadOn }: {
  readOn: (sourceId: string) => string | null;
  /** This country in the evidence release. */
  evidence: { year: number; rows: readonly GovernanceEvidenceRow[] } | null;
  series: readonly MeasureSeries[];
  /** Its figures in the conditions release. */
  components: readonly ConditionsPublicComponent[];
  scores: readonly ScoreRow[];
  bills: NonNullable<Awaited<ReturnType<typeof getBillsForJurisdiction>>>["rows"];
  membersReadOn: string | null;
}) {
  const sources: Record<string, PublisherSource> = {
    ...measurePublishers(readOn, Object.fromEntries(series.map(({ key, values }) => [key, `Values from ${values[0].year} to ${values.at(-1)!.year}`]))),
    members: { source: "civica_organization_roster_v1", name: "Civica’s checked membership lists, each from the organization’s own", edition: "One list for each organization", retrievedAt: membersReadOn },
  };
  for (const { sourceId, sourceOwner, sourceVintage, sourceUrl } of evidence?.rows ?? []) {
    sources[`release-${sourceId}`] = { source: sourceId, name: `${MEASURE_NAMES[sourceId] ?? sourceOwner}, for ${evidence!.year}`, edition: capital(readerReleaseLabel(sourceVintage)), retrievedAt: readOn(sourceId), url: sourceUrl };
  }
  for (const { sourceId, sourceName, upstreamRelease } of components) {
    const [name, url] = CONDITIONS_NAMES[sourceId] ?? [sourceName ?? undefined];
    sources[`conditions-${sourceId}`] = { source: sourceId, name, edition: editionInWords(upstreamRelease), retrievedAt: readOn(sourceId), url };
  }
  for (const { source, release, publisherEdition, observationPeriodLabel, retrievedAt } of scores) {
    sources[`frozen-${source}`] = { source, name: `${MEASURE_NAMES[source] ?? source}, as Civica’s release of ${release.quarter.replace("-", " ")} holds it`, edition: `${publisherEdition}, ${observationPeriodLabel}`, retrievedAt };
  }
  for (const { sourceId } of bills) {
    sources[`bills-${sourceId}`] = { source: sourceId, name: BILLS_SOURCE_LABELS[sourceId], edition: "The live record", retrievedAt: readOn(sourceId) };
  }
  return createSourceNotes<Exclude<DataNoteKey, keyof typeof CALCULATIONS>, keyof typeof CALCULATIONS>({ publishers: sources as Record<Exclude<DataNoteKey, keyof typeof CALCULATIONS>, PublisherSource>, calculations: CALCULATIONS });
}
