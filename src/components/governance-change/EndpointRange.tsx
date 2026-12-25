import type { GovernanceChangeRow } from "@/lib/governance-change/explorer";

export function formatNativeValue(value: number): string {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 3 }).format(value);
}

export function formatNativeDelta(value: number): string {
  const rendered = formatNativeValue(Math.abs(value));
  return value > 0 ? `+${rendered}` : value < 0 ? `−${rendered}` : "0";
}

/** The change range over neighbouring start and end years, and how many. */
export function EndpointRange({
  row,
}: {
  row: Pick<
    GovernanceChangeRow,
    "sensitivityMin" | "sensitivityMax" | "sensitivityWindowCount"
  >;
}) {
  const { sensitivityWindowCount: windows } = row;
  return (
    <>
      {formatNativeDelta(row.sensitivityMin)} to{" "}
      {formatNativeDelta(row.sensitivityMax)}{" "}
      <br />
      <small>
        {windows} {windows === 1 ? "window" : "windows"} compared
      </small>
    </>
  );
}
