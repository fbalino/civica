import { formatChartValue, type ValueFormat } from "@/lib/charts/format";
import type { GovernanceChangeRow } from "@/lib/governance-change/explorer";

/**
 * The smallest and largest change over neighbouring start and end years, and
 * how many pairs of years were compared. Printed as plain differences, like
 * the change beside it: a series whose low number is the favourable one is
 * turned back.
 */
export function EndpointRange({
  row: { sensitivityMin, sensitivityMax, sensitivityWindowCount: windows },
  format,
  isInverted = false,
}: {
  row: Pick<
    GovernanceChangeRow,
    "sensitivityMin" | "sensitivityMax" | "sensitivityWindowCount"
  >;
  format: ValueFormat;
  isInverted?: boolean;
}) {
  const [low, high] = isInverted ? [-sensitivityMax, -sensitivityMin] : [sensitivityMin, sensitivityMax];
  const signed = { ...format, signed: true };
  return (
    <>
      {formatChartValue(low, signed)} to {formatChartValue(high, signed)}
      <span className="sr-only">
        {" "}
        over {windows} {windows === 1 ? "pair" : "pairs"} of years
      </span>
    </>
  );
}
