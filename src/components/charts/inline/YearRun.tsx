import type { CSSProperties } from "react";

import { ChartArrival, PlotDot, PlotLine } from "@/components/charts";
import { CHART_NEUTRAL, linePath } from "@/lib/charts";
import type { ItemAttributes } from "./item";

export interface YearPoint {
  year: number;
  value: number;
  /** As printed, short enough for a narrow column: "$2.64bn". */
  text: string;
  item?: ItemAttributes;
}

export interface YearRunProps {
  /** Oldest first, one for each year. */
  points: readonly YearPoint[];
  color?: string;
}

/** Room for the dots above and below the run, in per cent of its height. */
const PAD = 14;

/**
 * A few years of one measure, every value printed over its dot. The height
 * shows only the shape between the lowest and the highest value. Years that do
 * not follow each other are not joined.
 */
export function YearRun({ points, color = CHART_NEUTRAL }: YearRunProps) {
  const values = points.map(({ value }) => value);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const x = (index: number) => ((index + 0.5) / points.length) * 100;
  const y = (value: number) => (high === low ? 50 : PAD + ((high - value) / (high - low)) * (100 - 2 * PAD));
  const columnOf = new Map(points.map(({ year }, i) => [year, i]));
  const path = linePath(points, { x: ({ year }) => year, y: ({ value }) => value, xScale: (year) => x(columnOf.get(year) ?? 0), yScale: y, maxStep: 1 });
  return (
    <ChartArrival className="year-run">
      <div className="year-run__plot" style={{ "--run-years": points.length } as CSSProperties}>
        <span className="year-run__line" aria-hidden="true">
          <PlotLine d={path.d} color={color} />
        </span>
        <ol>
          {points.map(({ year, text, value, item }, i) => (
            <li key={year} {...item}>
              <b>{text}</b>
              <svg className="chart-svg" aria-hidden="true" focusable="false">
                <PlotDot x={50} y={y(value)} r={4} color={color} at={points.length > 1 ? i / (points.length - 1) : 0} />
              </svg>
              <span>{year}</span>
            </li>
          ))}
        </ol>
      </div>
    </ChartArrival>
  );
}
