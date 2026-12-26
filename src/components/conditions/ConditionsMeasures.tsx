"use client";

import { useState } from "react";

import { Beeswarm, type BeeswarmColorBy } from "@/components/charts/distribution";
import type { ConditionsPublicComponent } from "@/lib/conditions/public-release";
import {
  CONDITIONS_MEASURES,
  EARLIER_HDI_EDITION,
  heldFigures,
  measureFinding,
  yearsHeld,
  type ReleaseCountry,
} from "@/lib/conditions/reader";

function publisherOf(countries: readonly ReleaseCountry[], id: string): ConditionsPublicComponent | undefined {
  return countries.find(({ components }) => components[id])?.components[id];
}

function PublisherLink({ component }: { component: ConditionsPublicComponent }) {
  return <a href={component.licenseUrl}>{component.sourceName ?? component.sourceId}</a>;
}

/**
 * The five measure distributions on /civica-conditions. Shares one Value /
 * Continent color choice across all five charts so readers keep their setting
 * as they scroll from measure to measure.
 */
export function ConditionsMeasures({
  countries,
  continents,
}: {
  countries: readonly ReleaseCountry[];
  continents: Readonly<Record<string, string | null>>;
}) {
  const [colorBy, setColorBy] = useState<BeeswarmColorBy>("value");
  const population = { count: countries.length, name: "states in this release" };

  return (
    <>
      {CONDITIONS_MEASURES.map((measure) => {
        const figures = heldFigures(countries, measure.id);
        const grouped = figures.map((item) => ({ ...item, group: continents[item.key] ?? null }));
        const publisher = publisherOf(countries, measure.id);
        return (
          <Beeswarm
            key={measure.id}
            id={measure.id.replaceAll("_", "-")}
            beside
            title={measureFinding(measure, figures, countries.length)}
            description={
              <>
                <p>{measure.about}</p>
                {figures.length > 0 ? <p>{yearsHeld(figures)}</p> : null}
                {measure.id === "hdi" && figures.some(({ filed }) => filed) ? <p>{EARLIER_HDI_EDITION}</p> : null}
              </>
            }
            source={
              publisher ? (
                <>
                  Source: <PublisherLink component={publisher} />.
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
            values={grouped}
            population={population}
          />
        );
      })}
    </>
  );
}
