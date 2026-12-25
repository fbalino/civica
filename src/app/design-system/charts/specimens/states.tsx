import Link from "next/link";

import { ChartFigure } from "@/components/charts";
import { ValueOriginNote } from "@/components/provenance/ValueOriginNote";

export function StateSpecimens() {
  return (
    <>
      <ChartFigure
        title="Example: a series with no observations"
        description="What the chart would show, in the same place as on a drawn figure."
        source="Source: the publisher that was checked."
        absence={{ status: "not_observed", reason: "The publisher covers this country but has released no value for it, so nothing is drawn." }}
      />
      <ChartFigure
        title="Human Development Index as a position from 0 to 100"
        description="UNDP’s value multiplied by 100. A number Civica works out is marked beside its source."
        source={
          <>
            Source: UNDP, Human Development Index.{" "}
            <ValueOriginNote origin={{ kind: "civica_calculation", transformationId: "conditions-hdi-fixed-bound/v2" }} />
          </>
        }
        absence={{
          status: "withheld",
          reason: (
            <>
              This reference page leaves the values out until Civica has checked UNDP’s reuse terms.{" "}
              <Link href="/licensing#rights-manifest">See what each source allows</Link>.
            </>
          ),
        }}
      />
    </>
  );
}
