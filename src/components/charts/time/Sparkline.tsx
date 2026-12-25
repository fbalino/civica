import { PlotDot, PlotLine } from "@/components/charts";
import { CHART_NEUTRAL, formatChartValue, linearScale, linePath, timeScale, type ValueFormat } from "@/lib/charts";
import { isObserved, rowsIn, type YearValue } from "./years";

export interface SparklineProps {
  /** The measure, for the sentence that replaces the drawing: "Rule of Law". */
  label: string;
  points: readonly YearValue[];
  /** The same years for every row of the table. */
  years: readonly [first: number, last: number];
  /** The publisher's full range, the same for every row. */
  range: readonly [low: number, high: number];
  format?: ValueFormat;
  /** Longest step in years that still draws a line. Default 1. */
  cadence?: number;
  color?: string;
}

/**
 * A series at the size of a table cell. It shows shape only, so print the
 * latest value in the next column. A hairline marks zero when the range
 * crosses it.
 */
export function Sparkline({ label, points, years, range, format, cadence = 1, color = CHART_NEUTRAL }: SparklineProps) {
  const rows = rowsIn(points, years);
  const observed = rows.filter(isObserved);
  if (observed.length === 0) return <span className="time-spark" data-empty="">No values</span>;
  const x = timeScale({ domain: [years[0], years[1]], ticks: [] });
  const y = linearScale({ domain: range, axis: "y", ticks: [] });
  const path = linePath(rows, { x: ({ year }) => year, y: ({ value }) => value, xScale: x, yScale: y, maxStep: cadence });
  const [first, last] = [observed[0], observed[observed.length - 1]];
  const say = ({ year, value }: { year: number; value: number }) => `${formatChartValue(value, format)} in ${year}`;
  const end = path.points[path.points.length - 1];
  return (
    <span className="time-spark">
      <span className="sr-only">{label}: {first === last ? say(first) : `${say(first)}, ${say(last)}`}</span>
      <svg className="chart-svg" width="100%" height="100%" aria-hidden="true" focusable="false">
        {range[0] < 0 && range[1] > 0 ? <g className="chart-grid"><line x1="0" x2="100%" y1={`${y(0)}%`} y2={`${y(0)}%`} /></g> : null}
        <PlotLine d={path.d} color={color} />
        {path.points.filter((point) => point.alone && point !== end).map((point) => <PlotDot key={point.x} x={point.x} y={point.y} r={2} color={color} />)}
        <PlotDot x={end.x} y={end.y} r={3} color={color} at={1} />
      </svg>
    </span>
  );
}
