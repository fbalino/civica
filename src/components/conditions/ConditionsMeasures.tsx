"use client";

import { useState } from "react";

import "@/components/charts/charts.css";
import "@/components/charts/distribution/distribution.css";
import { Beeswarm, type BeeswarmColorBy } from "@/components/charts/distribution/Beeswarm";
import type { ChartRamp, ValueFormat } from "@/lib/charts";

export interface ConditionsMeasureItem {
  id: string;
  title: string;
  about: string;
  yearsNote?: string;
  hdiEditionNote?: string;
  sourceName?: string;
  sourceUrl?: string;
  axis: string;
  format: ValueFormat;
  scale?: readonly [number, number];
  drawTo?: number;
  ramp: ChartRamp;
  center?: number;
  values: readonly { key: string; name: string; value: number; group?: string | null }[];
}

/**
 * The five measure distributions on /civica-conditions. Shares one Value /
 * Continent color choice across all five charts so readers keep their setting
 * as they scroll from measure to measure. Receives only the pre-extracted
 * series values from the server so full release rows stay out of RSC payloads.
 */
export function ConditionsMeasures({
  measures,
  populationCount,
}: {
  measures: readonly ConditionsMeasureItem[];
  populationCount: number;
}) {
  const [colorBy, setColorBy] = useState<BeeswarmColorBy>("value");
  const population = { count: populationCount, name: "states in this release" };

  return (
    <>
      {measures.map((measure) => (
        <Beeswarm
          key={measure.id}
          id={measure.id.replaceAll("_", "-")}
          beside
          title={measure.title}
          description={<p>{measure.about}</p>}
          notes={measure.yearsNote ? <p>{measure.yearsNote}</p> : undefined}
          about={measure.hdiEditionNote ? <p>{measure.hdiEditionNote}</p> : undefined}
          source={
            measure.sourceName && measure.sourceUrl ? (
              <>
                Source: <a href={measure.sourceUrl}>{measure.sourceName}</a>.
              </>
            ) : (
              "Not in this release."
            )
          }
          measure={measure.axis}
          format={measure.format}
          domain={measure.scale}
          drawTo={measure.drawTo}
          ramp={measure.ramp}
          center={measure.center}
          colorBy={colorBy}
          onColorByChange={setColorBy}
          groupLabel="Continent"
          values={measure.values}
          population={population}
        />
      ))}
    </>
  );
}
