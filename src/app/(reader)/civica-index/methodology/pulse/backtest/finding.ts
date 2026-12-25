import { peakOf, type EventTrajectoriesProps } from "@/components/charts/time";
import { formatChartValue, joinWords } from "@/lib/charts";

/** The days the page's own rule judges: "from day −30 through day +90". */
export const JUDGED_DAYS = { from: -30, to: 90 } as const;

const signed = (value: number) => formatChartValue(value, { digits: 1, signed: true });

/**
 * What a case's drawing shows, said once: the dimension that went furthest on
 * the days that are judged, and when. A larger movement outside them is drawn
 * and never named, because it had no part in the verdict.
 */
export function findingOf(rows: EventTrajectoriesProps["rows"]): string {
  const peaks = rows
    .flatMap(({ label, samples }) => {
      const peak = peakOf(samples, JUDGED_DAYS);
      return peak && peak.value !== 0 ? [{ label, ...peak }] : [];
    })
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const [first] = peaks;
  if (!first) return "No dimension moved on the days judged";
  const level = peaks.filter(({ value }) => signed(value) === signed(first.value));
  return level.length === 1
    ? `${first.label} moved furthest on the days judged, to ${signed(first.value)} on day ${formatChartValue(first.day, { signed: true })}`
    : `${joinWords(level.map(({ label }) => label))} moved furthest on the days judged, each to ${signed(first.value)}`;
}
