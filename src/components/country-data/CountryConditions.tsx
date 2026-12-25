import Link from "next/link";

import { CivicaConditionsPanel } from "@/components/conditions/CivicaConditionsPanel";
import { DataValueState } from "@/components/DataValueState";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { Disclosure } from "@/components/editorial/Disclosure";
import { FigureSection } from "@/components/editorial/FigureSection";
import { EmptyState, Notice } from "@/components/editorial/Notice";
import { SourceDot } from "@/components/SourceDot";
import { conditionsReleasePath, type ConditionsReleaseSlice } from "@/lib/conditions/public-release";
import { conditionsFigure } from "@/lib/conditions/unit-labels";
import { conditionsFinding } from "@/lib/country/data-findings";
import { sourceLabel } from "@/lib/data/sources";
import { parseDataValueStatus } from "@/lib/data/value-state";

const LABELS: Readonly<Record<string, string>> = {
  gdp_growth: "Growth of the economy",
  inflation: "Rise in prices",
  unemployment: "People looking for work",
  hdi: "Human Development Index",
  global_peace_index: "Global Peace Index",
};
const ORDER = Object.keys(LABELS);

/** Five figures about daily life, each as its publisher prints it. */
export function CountryConditions({ jurisdictionId, countryName, release, releaseStatus, retrieved }: {
  jurisdictionId: string;
  countryName: string;
  release: ConditionsReleaseSlice | null;
  releaseStatus: "available" | "unavailable";
  retrieved: (sourceId: string) => string | null;
}) {
  if (releaseStatus === "unavailable") {
    return (
      <Notice tone="warning">
        Conditions data is temporarily unavailable. That does not mean that {countryName} has none.
      </Notice>
    );
  }
  const components = (release?.calculations ?? [])
    .filter((calculation) => calculation.jurisdictionId === jurisdictionId)
    .flatMap((calculation) => calculation.components)
    .sort((a, b) => ORDER.indexOf(a.componentId) - ORDER.indexOf(b.componentId));
  if (!release || components.length === 0) {
    return <EmptyState title={`The conditions release has no figures for ${countryName}.`} />;
  }
  return (
    <FigureSection
      title={conditionsFinding(components) ?? `What is on record about conditions in ${countryName}`}
      notes={
        <>
          <p>Each figure is its publisher&rsquo;s own, in the unit it is published in. Civica does not add them up.</p>
          <p><Link href={conditionsReleasePath(release.release.releaseId)}>Every country in this release</Link></p>
        </>
      }
    >
      <DefinitionRows
        rows={components.map(({ componentId, nativeValue, nativeUnit, referenceYear, valueStatus, valueStatusReason, sourceId, sourceName }) => {
          const figure = nativeValue === null ? null : conditionsFigure(nativeValue, nativeUnit);
          return {
            key: componentId,
            term: LABELS[componentId] ?? componentId,
            value: figure ? <><strong>{figure.figure.replace("-", "−")}</strong> {figure.qualifier}</> : <DataValueState status={parseDataValueStatus(valueStatus)} reason={valueStatusReason} />,
            note: (
              <>
                {(sourceName ?? sourceLabel(sourceId)).replace(" — ", ", ")}{referenceYear === null ? null : `, ${referenceYear}`} <SourceDot source={sourceId} retrievedAt={retrieved(sourceId)} />
              </>
            ),
          };
        })}
      />
      <Disclosure look="line" summary="How Civica checks these figures, and where they fall on their scales">
        <CivicaConditionsPanel jurisdictionId={jurisdictionId} release={release} showHeading={false} />
      </Disclosure>
    </FigureSection>
  );
}
