import Link from "next/link";

import { MeasureRows, type Measure } from "@/components/charts/distribution";
import { CivicaConditionsPanel } from "@/components/conditions/CivicaConditionsPanel";
import { Disclosure } from "@/components/editorial/Disclosure";
import { EmptyState, Notice } from "@/components/editorial/Notice";
import { SourceDot } from "@/components/SourceDot";
import { joinWords, type ValueFormat } from "@/lib/charts";
import { conditionsReleasePath, type ConditionsPublicComponent, type ConditionsReleaseSlice } from "@/lib/conditions/public-release";
import { conditionsFigure } from "@/lib/conditions/unit-labels";
import { absenceInWords, conditionsFinding, editionInWords } from "@/lib/country/data-findings";
import { sourceLabel } from "@/lib/data/sources";
import type { ConditionsExtremes } from "@/lib/db/queries-conditions";
import { inSentence } from "@/lib/text/place-in-sentence";

interface Drawn {
  label: string;
  format: ValueFormat;
  /** The publisher's own whole scale. A rate has none, and runs from the lowest state to the highest. */
  scale?: { low: number; high: number; lowMeans: string; highMeans: string };
}

/** In the order a reader meets them. */
const DRAWN: Readonly<Record<string, Drawn>> = {
  gdp_growth: { label: "Growth of the economy in a year", format: { maxDigits: 2, unit: "%" } },
  inflation: { label: "Rise in prices in a year", format: { maxDigits: 2, unit: "%" } },
  unemployment: { label: "Share of the labor force looking for work", format: { maxDigits: 2, unit: "%" } },
  hdi: { label: "Human Development Index", format: { digits: 3 }, scale: { low: 0, high: 1, lowMeans: "lowest", highMeans: "highest" } },
  global_peace_index: { label: "Global Peace Index", format: { digits: 3 }, scale: { low: 1, high: 5, lowMeans: "most peaceful", highMeans: "least" } },
};
const ORDER = Object.keys(DRAWN);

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
  const years = new Set<number>();
  const measures = components
    .filter((component) => component !== older)
    .flatMap((component): Measure[] => {
      const { label, format, scale: own } = DRAWN[component.componentId];
      const value = component.nativeValue;
      // The year most states report: a handful of late reporters is no field to stand in.
      const ends = extremes.filter(({ releaseId, componentId }) => releaseId === release.release.releaseId && componentId === component.componentId).sort((x, y) => y.states - x.states)[0];
      const inside = ends && ends.low < ends.high && (value === null || (value >= ends.low && value <= ends.high));
      const scale = own ?? (inside ? { low: ends.low, high: ends.high, lowMeans: ends.lowName, highMeans: ends.highName } : { low: Math.min(0, value ?? 0), high: Math.max(1, value ?? 1) });
      if (!own && inside) years.add(ends.referenceYear);
      return [
        {
          id: component.componentId,
          label,
          publisher: [publisherOf(component), editionInWords(component.upstreamRelease) ?? component.referenceYear].filter(Boolean).join(", "),
          provenance: <SourceDot source={component.sourceId} retrievedAt={retrieved(component.sourceId)} />,
          scale: { ...scale, format, ticks: [scale.low, scale.high] },
          estimates: [{ id: slug, label: countryName, value, absence: absenceInWords(component.valueStatusReason) ?? undefined }],
        },
      ];
    });
  return (
    <>
      <MeasureRows
        beside
        title={conditionsFinding(components) ?? `What is on record about conditions in ${place}`}
        description={
          <>
            <p>Each figure is its publisher&rsquo;s own, in the unit it is published in. Civica does not add them up.</p>
            {years.size > 0 ? <p>The line under a percentage runs from the lowest sovereign state to the highest in {joinWords([...years].sort().map(String))}{measures.some(({ id }) => DRAWN[id].scale) ? "; the one under an index is its whole scale" : ""}.</p> : null}
            <p><Link href={conditionsReleasePath(release.release.releaseId)}>Every country in this release</Link></p>
          </>
        }
        intervalName="Publisher’s range"
        measures={measures}
        source={
          <>
            {[...new Set(components.filter((component) => component !== older).map(publisherOf))].join(", ")}, as Civica&rsquo;s conditions release holds them.{" "}
            {older ? <>The Human Development Index is under <a href="#longitudinal">Indicator history</a>.</> : null}
          </>
        }
      />
      <Disclosure summary="How Civica checks these figures, and the positions it works out from them">
        {older ? (
          <p>
            This release never changes, and its Human Development Index, {conditionsFigure(older.nativeValue as number, older.nativeUnit).figure}, is the one Civica held{" "}
            {editionInWords(older.upstreamRelease)?.replace("as held ", "") ?? "when it was made"}. The series under <a href="#longitudinal">Indicator history</a> is from a newer edition.
          </p>
        ) : null}
        <CivicaConditionsPanel jurisdictionId={jurisdictionId} release={{ ...release, calculations }} showHeading={false} />
      </Disclosure>
    </>
  );
}
