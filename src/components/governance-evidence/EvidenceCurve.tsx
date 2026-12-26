import type { ReactNode } from "react";

import { IntervalCurve } from "@/components/charts/distribution";
import { scaleEnds } from "@/components/charts/distribution/figure";
import { ValueOriginNote } from "@/components/provenance/ValueOriginNote";
import { SourceDot } from "@/components/SourceDot";
import type { GovernanceEvidenceRow } from "@/lib/ci/governance-evidence";
import { readerReleaseLabel } from "@/lib/indicators/release-label";
import {
  alike,
  evidenceAbsence,
  evidenceText,
  evidenceValue,
  type EvidenceMeasure,
  type EvidenceValue,
} from "@/lib/governance-evidence/measures";

/** What one measure says about one country, in a sentence or two. */
function reading(measure: EvidenceMeasure, name: string, own: EvidenceValue, world: readonly EvidenceValue[]): ReactNode {
  const others = alike(world, own.key);
  if (others === null) return <>No interval is given for {name}, so it is unclear how close it is to other states.</>;
  const states = others === 1 ? "1 other state" : `${others} other states`;
  if (own.interval && measure.interval) {
    return (
      <>
        {measure.interval} from {evidenceText(measure, own.interval.low)} to {evidenceText(measure, own.interval.high)}.{" "}
        {others === 0
          ? `No other state’s interval overlaps it, by Civica’s count.`
          : `The intervals of ${states} overlap it, by Civica’s count, so their order is uncertain.`}
      </>
    );
  }
  return (
    <>
      {measure.publisher} gives no interval for a country.{" "}
      {others === 0 ? `No other state has the same figure as ${name}, by Civica’s count.` : `By Civica’s count ${states} ${others === 1 ? "has" : "have"} the same figure.`}
    </>
  );
}

const ends = ({ scale }: EvidenceMeasure) => {
  const print = (value: number) => String(value).replace("-", "−");
  return `The scale runs from ${scaleEnds(scale).map(({ at, means }) => `${print(at)}, ${means}`).join(", to ")}.`;
};

/**
 * One publisher's measure of the whole world, on the publisher's own scale. On
 * a country's page that country stands out and its interval crosses the others.
 */
export function EvidenceCurve({ measure, world, states, country, row, retrievedAt, year, worldHref, opens = false, named = !country }: {
  measure: EvidenceMeasure;
  world: readonly EvidenceValue[];
  /** How many sovereign states the release covers. */
  states: number;
  country?: { slug: string; name: string };
  /** The country's stored row: its absence reason, its edition, and its terms. */
  row?: GovernanceEvidenceRow;
  retrievedAt: string | null;
  year: number;
  /** Where every country's figure can be read. */
  worldHref?: string;
  /** The figure the page opens with. */
  opens?: boolean;
  /** Whether every country can be pointed at. Without it only the two ends, or the page's own country, are named. */
  named?: boolean;
}) {
  const own = country && row ? evidenceValue(country, row) : null;
  const sorted = [...world].sort((a, b) => a.value - b.value);
  if (measure.scale.fromHigh) sorted.reverse();
  const [first, last] = [sorted[0], sorted[sorted.length - 1]];
  const title = country
    ? own
      ? `${measure.name}: ${evidenceText(measure, own.value)}`
      : `${measure.name}: no figure for ${country.name}`
    : first && last
      ? `${measure.name}, from ${evidenceText(measure, first.value)} to ${evidenceText(measure, last.value)}`
      : measure.name;
  return (
    <IntervalCurve
      beside
      headingLevel={2}
      arrival={opens ? "on-load" : undefined}
      id={measure.slug}
      title={title}
      description={
        <>
          <p>
            {measure.publisher}, {year}.{" "}
            {country ? own ? reading(measure, country.name, own, world) : `${evidenceAbsence(measure, year, row?.missingReason)}.` : measure.covers}
          </p>
        </>
      }
      notes={measure.caution ? <p>{measure.caution}</p> : undefined}
      about={<p>{ends(measure)}</p>}
      source={
        <>
          Source: {measure.publisher}, {measure.measure} <SourceDot source={measure.id.split(":")[0]} retrievedAt={retrievedAt} upstreamVintage={row && readerReleaseLabel(row.sourceVintage)} />
          {measure.calculation ? <ValueOriginNote origin={{ kind: "civica_calculation", transformationId: measure.calculation }} /> : null}
          {row ? (
            <>
              {" · "}
              <a href={row.sourceUrl} rel="external noreferrer">
                Publisher’s file<span className="sr-only">, {measure.measure}</span>
              </a>
            </>
          ) : null}
        </>
      }
      measure={measure.measure}
      publisher={measure.publisher}
      scale={measure.scale}
      intervalName={measure.interval ?? undefined}
      values={world}
      selected={country?.slug}
      population={{ count: states, name: "sovereign states" }}
      readable={named ? "all" : "selected"}
      table={worldHref ? { href: worldHref, label: country ? "See all countries on this measure" : "Open a country for its figures" } : undefined}
    />
  );
}
