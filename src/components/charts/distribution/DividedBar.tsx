import { ChartFigure, type FigureText } from "@/components/charts";
import { PartsBar } from "@/components/charts/inline";
import { formatChartValue } from "@/lib/charts";

export interface DividedBarProps extends FigureText {
  /** What is counted: "Facts". Heads the value column. */
  measure: string;
  /** What the parts are, for the table: "Sources behind the fact". */
  rowName: string;
  /** Every part, in an order that means something. They must add up to `whole`. */
  parts: readonly { id: string; label: string; value: number; color?: string }[];
  whole: number;
}

/**
 * One count divided into all of its parts. It refuses parts that do not add up,
 * so a group that was left out cannot pass unseen.
 */
export function DividedBar({ measure, rowName, parts, whole, ...text }: DividedBarProps) {
  const sum = parts.reduce((total, { value }) => total + value, 0);
  if (sum !== whole || parts.some(({ value }) => value < 0)) throw new RangeError(`The parts add up to ${sum}, not ${whole}`);
  const share = (value: number) => formatChartValue((value / whole) * 100, { digits: 1, unit: "%" });
  return (
    <ChartFigure
      {...text}
      ownStage
      table={{
        columns: [{ label: rowName }, { label: measure, numeric: true }, { label: "Share (Civica calculation)", numeric: true }],
        rows: parts.map(({ id, label, value }) => ({ id, cells: [label, formatChartValue(value), share(value)] })),
      }}
    >
      <PartsBar whole={whole} parts={parts.map(({ label, value, color }) => ({ name: label, text: formatChartValue(value), value, color }))} />
    </ChartFigure>
  );
}
