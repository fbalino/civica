import { IntentLink } from "@/components/IntentLink";

import { MeasureRows, type Measure } from "@/components/charts/distribution";
import { CivicaConditionsPanel } from "@/components/conditions/CivicaConditionsPanel";
import { Disclosure } from "@/components/editorial/Disclosure";
import { EmptyState, Notice } from "@/components/editorial/Notice";
import { SourceDot } from "@/components/SourceDot";
import { DataValueState } from "@/components/DataValueState";
import { DefinitionRows, type DefinitionRow } from "@/components/editorial/DefinitionRows";
import { FigureSection } from "@/components/editorial/FigureSection";
import { formatChartValue, joinWords, type ValueFormat } from "@/lib/charts";
import { conditionsReleasePath, type ConditionsPublicComponent, type ConditionsReleaseSlice } from "@/lib/conditions/public-release";
import { CONDITIONS_MEASURES } from "@/lib/conditions/reader";
import { conditionsFigure } from "@/lib/conditions/unit-labels";
import { absenceInWords, conditionsFinding, editionUnrecorded } from "@/lib/country/data-findings";
import { sourceLabel } from "@/lib/data/sources";
import type { ConditionsExtremes } from "@/lib/db/queries-conditions";
import { inSentence } from "@/lib/text/place-in-sentence";

interface Drawn {
  label: string;
  /** The publisher's own whole scale. A rate has none, and runs from the lowest state to the highest. */
  scale?: { low: number; high: number; lowMeans: string; highMeans: string };
}

/** In the order a reader meets them. Decimals come from CONDITIONS_MEASURES, so that a figure reads the same on every page. */
const DRAWN: Readonly<Record<string, Drawn>> = {
  gdp_growth: { label: "Growth of the economy in a year" },
  inflation: { label: "Rise in prices in a year" },
  unemployment: { label: "Share of the labor force looking for work" },
  hdi: { label: "Human Development Index", scale: { low: 0, high: 1, lowMeans: "lowest", highMeans: "highest" } },
  global_peace_index: { label: "Global Peace Index", scale: { low: 1, high: 5, lowMeans: "most peaceful", highMeans: "least" } },
};
const ORDER = Object.keys(DRAWN);
const FORMATS = new Map<string, ValueFormat>(CONDITIONS_MEASURES.map(({ id, format }) => [id, format]));

/** "World Bank — Economic Stability Indicators" is one publisher and one of its lists. */
const publisherOf = ({ sourceName, sourceId }: ConditionsPublicComponent) => (sourceName ?? sourceLabel(sourceId)).split(/ — |, /)[0];

/** Five figures about daily life, each as its publisher prints it, with where it falls. */
export function CountryConditions({ slug, jurisdictionId, countryName, release, releaseStatus, extremes, newerHdi, retrieved }: {
  slug: string;
  jurisdictionId: string;
  countryName: string;
  release: ConditionsReleaseSlice | null;
  releaseStatus: "available" | "unavailable";
  /** The lowest and highest state on each figure. */
  extremes: readonly ConditionsExtremes[];
  /** The page has the Human Development Index in a newer edition, under Indicator history. */
  newerHdi: boolean;
  retrieved: (sourceId: string) => string | null;
}) {
  const place = inSentence(countryName);
  if (releaseStatus === "unavailable") {
    return (
      <Notice tone="warning">
        Conditions data is temporarily unavailable. That does not mean that {place} has none.
      </Notice>
    );
  }
  const calculations = (release?.calculations ?? [])
    .filter((calculation) => calculation.jurisdictionId === jurisdictionId)
    .map((calculation) => ({
      ...calculation,
      scoreSourceName: calculation.scoreSourceName?.replace(" — ", ", ") ?? null,
      components: calculation.components.map((component) => ({ ...component, sourceName: component.sourceName?.replace(" — ", ", ") ?? null, valueStatusReason: absenceInWords(component.valueStatusReason) })),
    }));
  const components = calculations
    .flatMap((calculation) => calculation.components)
    .filter(({ componentId }) => componentId in DRAWN)
    .sort((a, b) => ORDER.indexOf(a.componentId) - ORDER.indexOf(b.componentId));
  if (!release || components.length === 0) {
    return <EmptyState title={`The conditions release has no figures for ${place}.`} />;
  }
  const older = newerHdi ? components.find(({ componentId, nativeValue }) => componentId === "hdi" && nativeValue !== null) : undefined;
  // The year most states report: a handful of late reporters is no field to stand in.
  const fieldOf = (id: string) => extremes.filter(({ releaseId, componentId }) => releaseId === release.release.releaseId && componentId === id).sort((x, y) => y.states - x.states)[0];
  const years = new Set<number>();
  const measures: Measure[] = [];
  /** Figures with no line to stand on: a rate of another year than the other states'. */
  const alone: DefinitionRow[] = [];
  for (const component of components) {
    if (component === older) continue;
    const { componentId, nativeValue: value, referenceYear, sourceId } = component;
    const { label, scale: own } = DRAWN[componentId];
    const format = FORMATS.get(componentId);
    const field = own ? undefined : fieldOf(componentId);
    const publisher = [publisherOf(component), referenceYear].filter(Boolean).join(", ");
    const provenance = <SourceDot source={sourceId} retrievedAt={retrieved(sourceId)} />;
    const absence = absenceInWords(component.valueStatusReason) ?? undefined;
    const comparable = field && field.low < field.high && (value === null || referenceYear === field.referenceYear);
    if (!own && !comparable) {
      alone.push({ key: componentId, term: label, value: value === null ? <DataValueState status="missing" reason={absence} /> : formatChartValue(value, format), note: <>{publisher} {provenance}</> });
      continue;
    }
    if (field) years.add(field.referenceYear);
    const scale = own ?? { low: field!.low, high: field!.high, lowMeans: field!.lowName, highMeans: field!.highName };
    measures.push({ id: componentId, label, publisher, provenance, scale: { ...scale, format, ticks: [scale.low, scale.high] }, estimates: [{ id: slug, label: countryName, value, absence }] });
  }
  const undatedEditions = components.filter((component) => component !== older && component.nativeValue !== null && editionUnrecorded(component.upstreamRelease)).map(({ componentId }) => DRAWN[componentId].label);
  const title = conditionsFinding(components) ?? `What is on record about conditions in ${place}`;
  const words = (
    <>
      <p>Each figure is its publisher&rsquo;s own, in the unit it is published in. Civica does not add them up.</p>
      {years.size > 0 ? <p>The line under a percentage runs from the lowest sovereign state to the highest in {joinWords([...years].sort().map(String))}{measures.some(({ id }) => DRAWN[id].scale) ? "; the one under an index is its whole scale" : ""}.</p> : null}
      <p><IntentLink href={conditionsReleasePath(release.release.releaseId)}>Every country in this release</IntentLink></p>
    </>
  );
  const source = (
    <>
      {[...new Set(components.filter((component) => component !== older).map(publisherOf))].join(", ")}, as Civica&rsquo;s conditions release holds them.{" "}
      {older ? <>The Human Development Index is under <a href="#longitudinal">Indicator history</a>.</> : null}
    </>
  );
  return (
    <>
      {measures.length > 0 ? (
        <MeasureRows
          beside
          title={title}
          description={words}
          intervalName="Publisher’s range"
          measures={measures}
          notes={undatedEditions.length > 0 ? <p>The release does not record which edition of the {joinWords(undatedEditions)} it holds.</p> : undefined}
          source={source}
        />
      ) : null}
      {alone.length > 0 ? (
        <FigureSection title={measures.length > 0 ? alone.length === 1 ? "One figure from another year" : "Figures from other years" : title} notes={measures.length > 0 ? <p>Most states’ figures are of a different year, so it is not set among them.</p> : words} source={measures.length > 0 ? undefined : source}>
          <DefinitionRows rows={alone} />
        </FigureSection>
      ) : null}
      <Disclosure summary="How Civica checks these figures, and the positions it works out from them">
        {older ? (
          <p>
            This release never changes. Its Human Development Index, {conditionsFigure(older.nativeValue as number, older.nativeUnit).figure}, can differ from the series under{" "}
            <a href="#longitudinal">Indicator history</a>{editionUnrecorded(older.upstreamRelease) ? ", and the release does not record which edition it came from" : ""}.
          </p>
        ) : null}
        <CivicaConditionsPanel jurisdictionId={jurisdictionId} release={{ ...release, calculations }} showHeading={false} />
      </Disclosure>
    </>
  );
}
