import type { FigureText } from "@/components/charts";
import { formatChartValue } from "@/lib/charts";
import { BarList } from "./BarList";

export interface Weight {
  id: string;
  label: string;
  /** Percent of the whole. */
  weight: number;
}

export interface WeightsBarProps extends FigureText {
  weights: readonly Weight[];
}

/**
 * The weights of a composite. One bar per part from a shared zero, because the
 * reader's question is how far the weights differ, and a dashed line shows
 * where all of them would sit if they were equal.
 */
export function WeightsBar({ weights, ...text }: WeightsBarProps) {
  const total = weights.reduce((sum, { weight }) => sum + weight, 0);
  if (weights.length === 0 || Math.abs(total - 100) > 0.5) {
    throw new RangeError(`Weights must add up to 100 percent, got ${total}`);
  }
  const equal = 100 / weights.length;
  return (
    <BarList
      {...text}
      measure="Weight"
      rowName="Part"
      format={{ unit: "%" }}
      rule={{ value: equal, label: `Equal weights, ${formatChartValue(equal, { unit: "%", digits: Number.isInteger(equal) ? 0 : 1 })}` }}
      rows={weights.map(({ id, label, weight }) => ({ id, label, value: weight }))}
    />
  );
}
