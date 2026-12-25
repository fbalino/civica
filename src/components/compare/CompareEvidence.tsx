import type { ReactNode } from "react";

import { MeasureRows } from "@/components/charts/distribution";
import { EmptyState } from "@/components/editorial/Notice";
import { SourceDot } from "@/components/SourceDot";
import type { ComparedPlace } from "@/lib/compare/compared";
import { comparedMeasures, evidenceFinding, evidenceGaps, gapSentences, type CountryEvidence } from "@/lib/compare/evidence";

/** Five measures, each country's estimate and interval on one publisher's scale at a time. */
export function CompareEvidence({ countries, evidence, children }: {
  countries: readonly ComparedPlace[];
  evidence: readonly CountryEvidence[];
  /** The full record of every figure, folded under the chart. */
  children?: ReactNode;
}) {
  const measures = comparedMeasures(countries, evidence);
  const gaps = gapSentences(evidenceGaps(countries, evidence));
  if (measures.length === 0) {
    return (
      <EmptyState title="No published governance figures for these countries">
        {gaps.map((sentence) => <p key={sentence}>{sentence}</p>)}
      </EmptyState>
    );
  }
  return (
    <>
      <MeasureRows
        beside
        title={evidenceFinding(countries, measures)}
        description={
          <>
            {gaps.map((sentence) => <p key={sentence}>{sentence}</p>)}
            <p>
              Each publisher keeps its own scale, and the scales are not lined
              up with each other. Where two intervals overlap, the order of the
              countries is uncertain.
            </p>
            <p>
              Civica counted the intervals. It does not average the measures or
              turn them into a ranking.
            </p>
          </>
        }
        intervalName="Publisher’s interval"
        notes={measures.filter(({ caution }) => caution).map(({ id, name, caution }) => <p key={id}>{name}: {caution}{id === "freedom_house:pr_cl_total" ? " Under History, its score runs the other way, from 0 to 100, and higher is freer." : null}</p>)}
        source="The publisher of each measure stands under its name."
        measures={measures.map(({ id, name, publisher, year, scale, estimates, retrievedAt, reversed }) => ({
          id,
          label: name,
          publisher: `${publisher}, ${year}${reversed ? `. ${reversed}` : ""}`,
          provenance: <SourceDot source={id.split(":")[0]} retrievedAt={retrievedAt} />,
          scale,
          estimates,
        }))}
      />
      {children}
    </>
  );
}
