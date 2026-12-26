import type { ReactNode } from "react";

import { SeatChart } from "@/components/charts/power";
import { FigureSection } from "@/components/editorial/FigureSection";
import { InfoNote } from "@/components/sources/InfoNote";
import { ChamberSource, hasSeatRecord } from "@/components/factbook/ChamberSource";
import type { ComparedPlace } from "@/lib/compare/compared";
import { chamberFinding, chamberRemark, seatChambers } from "@/lib/compare/chambers";
import type { getLegislatureComposition } from "@/lib/db/queries-government";
import { toLegislatureChamber } from "@/lib/legislatures/chamber-view";
import { CompareColumnHeader } from "./CompareColumnHeader";

type Composition = Awaited<ReturnType<typeof getLegislatureComposition>>;

export interface CompareChambersProps {
  countries: readonly { place: ComparedPlace; chambers: Composition }[];
}

const kindOf = ({ body }: Composition[number]) => (body.chamberType ?? "").toLowerCase();

/** A country's two chambers. One that has a single chamber keeps it with the lower houses. */
function chambersOf({ place, chambers }: CompareChambersProps["countries"][number]) {
  const lower = chambers.find((chamber) => ["lower", "unicameral"].includes(kindOf(chamber))) ?? chambers.find((chamber) => kindOf(chamber) !== "upper");
  const upper = chambers.find((chamber) => kindOf(chamber) === "upper");
  const lowerChamber = lower && toLegislatureChamber(lower.body, lower.composition, "lower");
  const upperChamber = upper && toLegislatureChamber(upper.body, upper.composition, "upper");
  const seats = seatChambers([lowerChamber, upperChamber].filter((chamber) => chamber !== undefined));
  return { place, single: lower !== undefined && kindOf(lower) === "unicameral", lowerChamber, upperChamber, seats };
}

/** Every chamber at one seat size: the lower and single houses side by side, then the upper ones. */
export function CompareChambers({ countries }: CompareChambersProps) {
  if (countries.length === 0) return null;
  const legislatures = countries.map(chambersOf);
  const drawn = legislatures.flatMap(({ seats }) => [...seats.values()]);
  const chart = (seats: ReturnType<typeof seatChambers>, id: string, source: ReactNode) => {
    const chamber = seats.get(id);
    if (!chamber) {
      return (
        <>
          <p className="compare-absent">Number of seats unknown.</p>
          {source}
        </>
      );
    }
    return <SeatChart headingLevel={4} title={chamberFinding(chamber)} description={chamberRemark(chamber)} source={source} chambers={[chamber]} alongside={drawn.filter((other) => other !== chamber)} />;
  };
  return (
    <>
      <FigureSection
        title={
          <>
            Lower or only chambers{" "}
            <InfoNote label="About these chamber diagrams">
              <p>Each dot is one seat, drawn at the same size in every chamber. The largest party is placed on the left, so a party’s position says nothing about its politics.</p>
              <p>Colors only tell apart the parties within a country, and the shares and majority lines are Civica’s calculation.</p>
            </InfoNote>
          </>
        }
      >
        <div className="compare-columns">
          {legislatures.map(({ place, single, lowerChamber, seats }) => (
            <div key={place.slug}>
              <CompareColumnHeader place={place} plain />
              {lowerChamber ? (
                <>
                  {chart(seats, lowerChamber.id, hasSeatRecord(lowerChamber) ? <ChamberSource chamber={lowerChamber} /> : null)}
                  {single ? <p className="compare-aside">The only chamber.</p> : null}
                </>
              ) : (
                <p className="compare-absent">No data on a legislature.</p>
              )}
            </div>
          ))}
        </div>
      </FigureSection>
      {legislatures.some(({ upperChamber }) => upperChamber) ? (
        <FigureSection title="Upper chambers">
          <div className="compare-columns">
            {legislatures.map(({ place, single, upperChamber, seats }) => (
              <div key={place.slug}>
                <CompareColumnHeader place={place} plain />
                {upperChamber ? (
                  chart(seats, upperChamber.id, hasSeatRecord(upperChamber) ? <ChamberSource chamber={upperChamber} /> : null)
                ) : (
                  <p className="compare-absent">{single ? "It has no upper chamber." : "No data on an upper chamber."}</p>
                )}
              </div>
            ))}
          </div>
        </FigureSection>
      ) : null}
    </>
  );
}
