import type { CSSProperties, ReactNode } from "react";

import { needsEdge } from "@/lib/charts/palette";
import { LAYOUTS, layoutsAttribute, type Layout } from "@/lib/charts/labels";

export interface LegendItem {
  label: ReactNode;
  color?: string;
  /** A smooth gradient strip built from the ramp tokens. */
  ramp?: readonly string[];
  /** Custom CSS gradient for an axis-true diverging strip. Overrides `ramp.join`. */
  rampGradient?: string;
  /** Percentage along the ramp strip (0 to 100) where zero sits, for a small reference mark. */
  rampZero?: number;
  /** Label printed to the left of a ramp strip (the low end). */
  rampFrom?: ReactNode;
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
export function Legend({ items, title, controls }: { items: readonly LegendItem[]; title?: string; controls?: ReactNode }) {
  const used = LAYOUTS.filter((layout) => items.some(({ layouts = LAYOUTS }) => layouts.includes(layout)));
  if (used.length === 0 && !controls) return null;
  return (
    <div className="chart-legend" data-layouts={used.length > 0 ? layoutsAttribute(used) : undefined}>
      {title ? <span className="chart-legend__title">{title}</span> : null}
      {used.length > 0 ? (
        <ul>
          {items.map(({ label, color, ramp, rampGradient, rampZero, rampFrom, shape = "box", value, layouts = LAYOUTS }, i) => layouts.length === 0 ? null : (
            <li key={i} data-layouts={layoutsAttribute(layouts)}>
              {(ramp && ramp.length > 0) || rampGradient ? (
                <>
                  {rampFrom ? <span className="chart-legend__name">{rampFrom}</span> : null}
                  <span
                    className="chart-ramp"
                    aria-hidden="true"
                    style={{ "--chart-ramp": rampGradient ?? `linear-gradient(in oklab to right, ${(ramp ?? []).join(", ")})` } as CSSProperties}
                  >
                    {rampZero !== undefined && rampZero > 0 && rampZero < 100 ? (
                      <span className="chart-ramp__zero" style={{ left: `${rampZero}%` }} />
                    ) : null}
                  </span>
                </>
              ) : (
                <ChartKey shape={shape} color={color} />
              )}
              <span className="chart-legend__name">{label}</span>
              {value === undefined ? null : <span className="chart-legend__value">{value}</span>}
            </li>
          ))}
        </ul>
      ) : null}
      {controls ? <div className="chart-legend__controls">{controls}</div> : null}
    </div>
  );
}
