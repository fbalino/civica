import type { ReactNode } from "react";

import { Disclosure } from "@/components/editorial/Disclosure";
import { GovernanceEvidenceTable } from "@/components/governance-evidence/GovernanceEvidenceTable";
import { IntentLink } from "@/components/IntentLink";
import { ScoresAndRankings } from "@/components/scores/ScoresAndRankings";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { StripDistribution } from "./figures";
import { joinWords, type ValueFormat } from "@/lib/charts";
import type { GovernanceEvidenceRow } from "@/lib/ci/governance-evidence";
import type { ScoreRow } from "@/lib/ci/publisher-scores";
import { inWords, medianFinding } from "@/lib/country/data-findings";
import type { IndicatorWorldFigure } from "@/lib/db/queries-indicators";
import type { EvidenceValue } from "@/lib/governance-evidence/measures";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { capital } from "@/lib/text/case";
import type { DataCite, DataNoteKey } from "./notes";

/** Everyone who could stand on a strip. */
export const STATES = { count: directory.rows.filter(({ statusType }) => statusType === "sovereign_state").length, name: "sovereign states" };

interface Scale {
  id: string;
  note: DataNoteKey;
  measure: string;
  publisher: string;
  range: string;
  domain: readonly [number, number];
  format?: ValueFormat;
}

/** Measures whose publishers let a higher number mean more of what they name, each on the publisher's whole scale. */
const SCALES: readonly Scale[] = [
  { id: "vdem:v2x_libdem", note: "release-vdem", measure: "Liberal Democracy Index", publisher: "V-Dem", range: "0 to 1", domain: [0, 1], format: { digits: 3 } },
  { id: "worldbank_wgi:va.est", note: "release-worldbank_wgi", measure: "Voice and Accountability", publisher: "World Bank", range: "−2.5 to 2.5", domain: [-2.5, 2.5], format: { digits: 2 } },
  { id: "worldbank_wgi:rl.est", note: "release-worldbank_wgi", measure: "Rule of Law", publisher: "World Bank", range: "−2.5 to 2.5", domain: [-2.5, 2.5], format: { digits: 2 } },
  // The evidence release holds this publisher's two older ratings; the score is the one a reader knows, and the one on the first page.
  { id: "freedom_house:fh_total_score", note: "fh", measure: "Freedom in the World", publisher: "Freedom House", range: "0 to 100", domain: [0, 100] },
  { id: "transparency_intl:score", note: "release-transparency_intl", measure: "Corruption Perceptions Index", publisher: "Transparency International", range: "0 to 100", domain: [0, 100], format: { maxDigits: 1 } },
];

/** Every state's figures by measure ("vdem:v2x_libdem"). */
export type World = Readonly<Record<string, readonly Pick<EvidenceValue, "key" | "name" | "value">[]>>;

/** The evidence release and, beside it, the measure it does not hold. */
export const worldOf = (release: Readonly<Record<string, readonly EvidenceValue[]>>, more: readonly IndicatorWorldFigure[]): World => ({
  ...release,
  ...Object.fromEntries([...Map.groupBy(more, ({ measure }) => measure)].map(([measure, figures]) => [measure, figures.map(({ key, name, value }) => ({ key, name, value }))])),
});

/** The scales the country is on. */
export const scalesOf = (slug: string, world: World) => SCALES.filter(({ id }) => world[id]?.some(({ key }) => key === slug));

/**
 * The country among every sovereign state, measure by measure on each
 * publisher's scale, with the range the publisher gives around its own figure.
 * It shows a place and prints no rank.
 */
export function amongStates({ slug, countryName, year, world, rows }: {
  slug: string;
  countryName: string;
  year: number;
  world: World;
  rows: readonly GovernanceEvidenceRow[];
}, cite: DataCite): ReactNode {
  const scales = scalesOf(slug, world);
  if (scales.length === 0) return null;
  const missing = SCALES.filter((scale) => !scales.includes(scale));
  const strips = scales.map(({ id, note, measure, publisher, range, domain, format }) => {
    const own = rows.find(({ sourceId, indicatorId }) => `${sourceId}:${indicatorId}` === id);
    return {
      id,
      label: `${measure}, ${publisher}, ${range}`,
      provenance: <SourceMark notes={cite(note)} />,
      domain,
      format,
      values: world[id].map(({ key, name, value }) => ({ key, name, value })),
      interval: own && own.uncertaintyLower !== null && own.uncertaintyUpper !== null ? { low: own.uncertaintyLower, high: own.uncertaintyUpper } : undefined,
    };
  });
  const [medianNote] = cite("median");
  return (
    <StripDistribution
      beside
      title={medianFinding(strips.map(({ values }) => ({ own: values.find(({ key }) => key === slug)?.value ?? null, values: values.map(({ value }) => value) })))!}
      description={
        <>
          <p>Each tick marks one sovereign state in {year}; a higher value means more of what the publisher measures{scales.some(({ id }) => id === "transparency_intl:score") ? " (on the Corruption Perceptions Index, less perceived corruption)" : ""}.</p>
          <p>Longitudinal trends appear under <IntentLink href={`/country/${slug}#evidence`}>Evidence</IntentLink> on the Factbook tab.</p>
        </>
      }
      selected={{ key: slug, name: countryName }}
      strips={strips}
      population={STATES}
      notes={missing.length > 0 ? <p>Not on record for {countryName} in {year}: {joinWords(missing.map(({ measure, publisher }) => `${measure} (${publisher})`))}.</p> : undefined}
      about={
        <>
          <p>A difference between two countries that is smaller than the publisher’s interval says little, because either estimate could plausibly lie that much higher or lower.</p>
          <p>{medianNote.name}</p>
        </>
      }
      source={<SourceLine notes={cite(...new Set(scales.map(({ note }) => note)), "median")} showCalculations={false} />}
    />
  );
}

/** The same figures as the two frozen releases hold them, with everything each one says about itself. */
export function evidenceInFull({ countryName, jurisdictionId, evidence, scores }: {
  countryName: string;
  jurisdictionId: string;
  evidence: { year: number; rows: GovernanceEvidenceRow[] };
  /** Null when the read failed. */
  scores: ScoreRow[] | null;
}, cite: DataCite): ReactNode {
  const marks = Object.fromEntries(evidence.rows.map(({ sourceId }) => [sourceId, <SourceMark key={sourceId} notes={cite(`release-${sourceId}`)} />]));
  const frozen = Object.fromEntries((scores ?? []).map(({ source }) => [source, <SourceMark key={source} notes={cite(`frozen-${source}`)} />]));
  return (
    <Disclosure id="governance-evidence" summary="Each measure in full: what it covers, its range, its edition, and the publisher’s file" meta={evidence.year}>
      <GovernanceEvidenceTable countryName={countryName} rows={evidence.rows} marks={marks} />
      {scores?.length !== 0 ? (
        <>
          <h3 className="data-fold__title">{scores?.length ? `${capital(inWords(scores.length))} ${scores.length === 1 ? "figure" : "figures"} from an older release` : "An older release"}</h3>
          <p>Released sets do not change, so a citation of one stays right. <a href="/rankings">Every country, measure by measure</a></p>
          <ScoresAndRankings jurisdictionId={jurisdictionId} countryName={countryName} rows={scores} marks={frozen} />
        </>
      ) : null}
    </Disclosure>
  );
}
