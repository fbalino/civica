import type { CSSProperties, ReactNode } from "react";

import { needsEdge } from "@/lib/charts/palette";
import { LAYOUTS, layoutsAttribute, type Layout } from "@/lib/charts/labels";

export interface LegendItem {
  label: ReactNode;
  color?: string;
  /**
   * Mirror the mark: a box for bars and areas, a line for lines. `band` runs under a whole name, `outlined` is
   * land without a value, and `gap` is the diamond of a country without a class. Default box.
   */
  shape?: "box" | "line" | "band" | "dot" | "ring" | "interval" | "frame" | "tick" | "hatch" | "outlined" | "gap";
  /** A count or value printed after the name. */
  value?: ReactNode;
  /** Layouts that need the entry. Leave out the ones where the drawing itself carries the whole name. Default: all. */
  layouts?: readonly Layout[];
}

/** The small mark that stands for one kind of mark in a chart, in its key or beside a name. The only place that draws one. */
export function ChartKey({ shape = "box", color }: Pick<LegendItem, "shape" | "color">) {
  return (
    <span
      className="chart-key"
      data-shape={shape}
      data-edge={needsEdge(color) ? "" : undefined}
      style={color ? ({ "--chart-mark": color } as CSSProperties) : undefined}
      aria-hidden="true"
    />
  );
}

/**
 * Names every color in a chart. Leave it out when there is one series, or
 * when each mark is named beside it.
 */
export function Legend({ items, title }: { items: readonly LegendItem[]; title?: string }) {
  const used = LAYOUTS.filter((layout) => items.some(({ layouts = LAYOUTS }) => layouts.includes(layout)));
  if (used.length === 0) return null;
  return (
    <div className="chart-legend" data-layouts={layoutsAttribute(used)}>
      {title ? <span className="chart-legend__title">{title}</span> : null}
      <ul>
        {items.map(({ label, color, shape = "box", value, layouts = LAYOUTS }, i) => layouts.length === 0 ? null : (
          <li key={i} data-layouts={layoutsAttribute(layouts)}>
            <ChartKey shape={shape} color={color} />
            <span className="chart-legend__name">{label}</span>
            {value === undefined ? null : <span className="chart-legend__value">{value}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
