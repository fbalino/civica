import Link from "next/link";
import { IntentLink } from "@/components/IntentLink";

import { DataTable } from "@/components/editorial/DataTable";
import { EmptyState, Note, Notice } from "@/components/editorial/Notice";
import { DataValueState } from "@/components/DataValueState";
import type { ComparedPlace } from "@/lib/compare/compared";
import {
  conditionsReleasePath,
  type ConditionsReleaseSlice,
} from "@/lib/conditions/public-release";
import { CONDITIONS_MEASURES, EARLIER_HDI_EDITION, isFiled, yearInWords } from "@/lib/conditions/reader";
import { conditionsFigure } from "@/lib/conditions/unit-labels";
import { formatChartValue } from "@/lib/charts/format";
import { parseDataValueStatus } from "@/lib/data/value-state";
import { compareColumns } from "./CompareColumnHeader";

export interface CompareConditionsProps {
  countries: readonly ComparedPlace[];
  release: ConditionsReleaseSlice | null;
  releaseUnavailable?: boolean;
}

/**
 * One immutable Conditions release side by side, publisher figures only: each
 * with its unit, its year, and the kind of gap where there is none. Civica's
 * 0 to 100 positions are never shown here, so what the note promises holds
 * (CLM-020).
 */
export function CompareConditions({
  countries,
  release,
  releaseUnavailable = false,
}: CompareConditionsProps) {
  if (countries.length === 0) return null;
  if (!release) {
    return releaseUnavailable ? (
      <Notice tone="warning">
        Conditions figures are temporarily unavailable.
      </Notice>
    ) : (
      <EmptyState title="No Conditions figures are available yet" />
    );
  }

  const components = countries.map(({ id }) =>
    release.calculations.filter(({ jurisdictionId }) => jurisdictionId === id).flatMap((calculation) => calculation.components),
  );
  if (components.every((list) => list.length === 0)) {
    return <EmptyState title="No Conditions figures for these countries" />;
  }
  return (
    <>
      <DataTable
        caption="Living conditions in the publishers’ own units"
        captionHidden
        narrow="columns"
        rows={CONDITIONS_MEASURES.flatMap(({ id, label, format }) => {
          const own = components.map((list) => list.find(({ componentId }) => componentId === id));
          const known = own.find((component) => component !== undefined);
          if (!known) return [];
          return [
            {
              id,
              label: (
                <>
                  {label}
                  <span className="compare-aside">
                    {conditionsFigure(0, known.nativeUnit).qualifier}. <a href={known.licenseUrl}>{known.sourceName ?? known.sourceId}</a>
                  </span>
                </>
              ),
              cells: own.map((component) =>
                component === undefined ? (
                  <DataValueState key={id} status="missing" label="Not in this release" />
                ) : (
                  <>
                    <DataValueState status={parseDataValueStatus(component.valueStatus)} reason={component.valueStatusReason}>
                      {component.nativeValue === null ? "Not available" : formatChartValue(component.nativeValue, format)}
                    </DataValueState>
                    {component.nativeValue === null || component.referenceYear === null ? null : <span className="compare-year">{yearInWords(component)}</span>}
                  </>
                ),
              ),
            },
          ];
        })}
        rowKey={(row) => row.id}
        columns={compareColumns(countries, "Measure")}
      />
      <Note>
        Years can differ between countries and measures. Civica does not rescale,
        rank or combine these figures.{" "}
        {components.some((list) => list.some((component) => component.componentId === "hdi" && component.nativeValue !== null && isFiled(component))) ? <>{EARLIER_HDI_EDITION} </> : null}
        All come from{" "}
        <IntentLink href={conditionsReleasePath(release.release.releaseId)}>one release</IntentLink>{" "}
        with its own <Link href="/civica-conditions/methodology">codebook</Link>.
      </Note>
    </>
  );
}
