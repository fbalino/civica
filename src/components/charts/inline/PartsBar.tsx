import { Fragment, type CSSProperties, type ReactNode } from "react";

import { ChartArrival, PlotBar } from "@/components/charts";
import { CHART_CATEGORICAL, CHART_CONTEXT, CHART_NEUTRAL, needsEdge } from "@/lib/charts";
import type { ItemAttributes } from "./item";

export interface InlinePart {
  name: string;
  /** As printed: "36.5%". */
  text: ReactNode;
  value: number;
  /** A color the part keeps wherever it appears. Without one it takes the next free slot. */
  color?: string;
  /** Named by nobody: "Other", "Unspecified". Several of these share one line and the quiet color. */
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

/** Colors for the parts: their own first, then free slots in order. A named part past the last slot takes the dark neutral, what nobody names the pale one. */
export function partColors(parts: readonly InlinePart[]): string[] {
  const free = CHART_CATEGORICAL.filter((slot) => !parts.some(({ color }) => color === slot));
  return parts.map(({ color, other }) => (other ? CHART_CONTEXT : (color ?? free.shift() ?? CHART_NEUTRAL)));
}

/** One line for each color, so that the key can be read back to the bar: parts that share a neutral stand in one line. */
function linesOf(parts: readonly InlinePart[], colors: readonly string[]) {
  const lines = new Map<string, InlinePart[]>();
  parts.forEach((part, i) => lines.set(colors[i], [...(lines.get(colors[i]) ?? []), part]));
  return [...lines].map(([color, members]) => ({ color, members }));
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
        {linesOf(parts, colors).map(({ color, members }) => {
          const key = <span className="chart-key" data-edge={needsEdge(color) ? "" : undefined} style={{ "--chart-mark": color } as CSSProperties} aria-hidden="true" />;
          const [{ name, text, item }] = members;
          return members.length === 1 ? (
            <li key={name} {...item}>
              {key}
              <span>{name}</span>
              <b>{text}</b>
            </li>
          ) : (
            <li key={color} className="parts-bar__shared">
              {key}
              <span>
                {members.map((member, i) => (
                  <Fragment key={member.name}>
                    {i > 0 ? ", " : null}
                    <span {...member.item}>{member.name} <b>{member.text}</b></span>
                  </Fragment>
                ))}
              </span>
            </li>
          );
        })}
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
