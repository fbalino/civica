import type { CSSProperties, ReactNode } from "react";

import { ChartArrival, PlotBar } from "@/components/charts";
import { CHART_CATEGORICAL, CHART_CONTEXT, needsEdge } from "@/lib/charts";
import type { ItemAttributes } from "./item";

export interface InlinePart {
  name: string;
  /** As printed: "36.5%". */
  text: ReactNode;
  value: number;
  /** A colour the part keeps wherever it appears. Without one it takes the next free slot. */
  color?: string;
  /** Named by nobody: "Other", "None or unspecified". It takes the quiet colour. */
  other?: boolean;
  item?: ItemAttributes;
}

interface PartsBarProps {
  /** Largest first. */
  parts: readonly InlinePart[];
  /** What the full width stands for, in the unit of the values. */
  whole: number;
  /** Names what the source leaves out, when it is more than rounding. The bar shows how much; no publisher printed a number for it. */
  rest?: string | null;
  /** For one text that lists all the parts. */
  item?: ItemAttributes;
}

/** Colours for the parts: their own first, then free slots in order. */
export function partColors(parts: readonly InlinePart[]): string[] {
  const free = CHART_CATEGORICAL.filter((slot) => !parts.some(({ color }) => color === slot));
  return parts.map(({ color, other }) => (other ? CHART_CONTEXT : (color ?? free.shift() ?? CHART_CONTEXT)));
}

/** Parts of one whole as a single bar, with each part named and its value printed. */
export function PartsBar({ parts, whole, rest = null, item: listItem }: PartsBarProps) {
  const colors = partColors(parts);
  const sum = parts.reduce((total, { value }) => total + value, 0);
  const width = Math.max(whole, sum);
  const starts = parts.map((_, i) => (parts.slice(0, i).reduce((total, { value }) => total + value, 0) / width) * 100);
  return (
    <ChartArrival className="parts-bar">
      <svg className="chart-svg parts-bar__bar" aria-hidden="true" focusable="false">
        {parts.map(({ name, value }, i) => (
          <PlotBar key={name} x0={starts[i]} x1={starts[i] + (value / width) * 100} color={colors[i]} at={starts[i] / 100} />
        ))}
      </svg>
      <ul {...listItem}>
        {parts.map(({ name, text, item }, i) => (
          <li key={name} {...item}>
            <span className="chart-key" data-edge={needsEdge(colors[i]) ? "" : undefined} style={{ "--chart-mark": colors[i] } as CSSProperties} aria-hidden="true" />
            <span>{name}</span>
            <b>{text}</b>
          </li>
        ))}
        {rest ? (
          <li className="parts-bar__rest">
            <span className="chart-key" aria-hidden="true" />
            <span>{rest}</span>
          </li>
        ) : null}
      </ul>
    </ChartArrival>
  );
}
