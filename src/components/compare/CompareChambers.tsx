import type { ReactNode } from "react";

import { SeatChart } from "@/components/charts/power";
import { FigureSection } from "@/components/editorial/FigureSection";
import { ChamberSource } from "@/components/factbook/ChamberSource";
import type { ComparedPlace } from "@/lib/compare/compared";
import { chamberFinding, seatChambers } from "@/lib/compare/chambers";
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

/** A chamber without party rows says so once, under its seats. */
const hasRows = ({ parties, withheldReason }: ReturnType<typeof toLegislatureChamber>) => parties.length > 0 || withheldReason !== null;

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
          <p className="compare-absent">The number of seats is not on record.</p>
          {source}
        </>
      );
    }
    return <SeatChart headingLevel={4} title={chamberFinding(chamber)} description={null} source={source} chambers={[chamber]} alongside={drawn.filter((other) => other !== chamber)} />;
  };
  return (
    <>
      <FigureSection
        title="Lower and single chambers"
        notes={
          <>
            <p>One dot is one seat, and a seat has the same size in every chamber on this page. The largest party stands at the left, which says nothing about its politics.</p>
            <p>Colors tell parties apart inside one country. Shares and majority lines are Civica&rsquo;s arithmetic.</p>
          </>
        }
      >
        <div className="compare-columns">
          {legislatures.map(({ place, single, lowerChamber, seats }) => (
            <div key={place.slug}>
              <CompareColumnHeader place={place} plain />
              {lowerChamber ? (
                <>
                  {chart(seats, lowerChamber.id, hasRows(lowerChamber) ? <ChamberSource chamber={lowerChamber} /> : null)}
                  {single ? <p className="compare-aside">The only chamber.</p> : null}
                </>
              ) : (
                <p className="compare-absent">No chamber is on record.</p>
              )}
            </div>
          ))}
        </div>
      </FigureSection>
      {legislatures.some(({ upperChamber }) => upperChamber) ? (
        <FigureSection title="Upper chambers" notes={<p>Drawn to the same scale as the chambers above.</p>}>
          <div className="compare-columns">
            {legislatures.map(({ place, single, upperChamber, seats }) => (
              <div key={place.slug}>
                <CompareColumnHeader place={place} plain />
                {upperChamber ? (
                  chart(seats, upperChamber.id, hasRows(upperChamber) ? <ChamberSource chamber={upperChamber} /> : null)
                ) : (
                  <p className="compare-absent">{single ? "It has no upper chamber." : "No upper chamber is on record."}</p>
                )}
              </div>
            ))}
          </div>
        </FigureSection>
      ) : null}
    </>
  );
}
