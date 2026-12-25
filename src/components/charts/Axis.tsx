import type { CSSProperties } from "react";

import { EDGE_TICK, layoutsAttribute, tickLayouts, type Layout } from "@/lib/charts/labels";
import type { TickedScale } from "@/lib/charts/scales";

export interface AxisSpec {
  scale: TickedScale;
  /** What the numbers are, with their unit. Omit only when the ticks say it themselves, as years do. */
  title?: string;
  /** Draw gridlines at the ticks. Default: on for y, off for x. */
  grid?: boolean;
}

/** Width taken beside a horizontal axis by other parts of the chart, in pixels, per layout. */
export interface Gutter {
  narrow: number;
  wide: number;
}

/**
 * Tick labels along one side of a plot, set in HTML at their own size.
 * Horizontal labels that would collide are dropped evenly, by as many as each
 * layout needs, and take their gridline with them. Both ends keep theirs.
 */
export function Axis({ scale, side, gutter }: { scale: TickedScale; side: "top" | "bottom" | "left"; gutter?: Gutter }) {
  const horizontal = side !== "left";
  const layouts = horizontal ? tickLayouts(scale.ticks, gutter) : undefined;
  return (
    <div className="chart-axis" data-side={side} aria-hidden="true">
      {scale.ticks.map((tick, i) => {
        if (layouts?.[i].length === 0) return null;
        const style: CSSProperties = horizontal ? { left: `${tick.at}%` } : { top: `${tick.at}%` };
        const edge = !horizontal || tick.centred ? undefined : tick.at < EDGE_TICK ? "start" : tick.at > 100 - EDGE_TICK ? "end" : undefined;
        return (
          <span key={`${tick.at} ${tick.label}`} className="chart-tick" data-edge={edge} data-layouts={layouts && layoutsAttribute(layouts[i])} style={style}>
            {tick.label}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Hairlines at a scale's ticks. Goes inside the plot's svg, before the marks.
 * `layouts`, from `tickLayouts`, hides a line where its label has no room.
 * Vertical lines can start lower, at `from`, under names that stand over the marks.
 */
export function Grid({ scale, axis, layouts, from = 0 }: { scale: TickedScale; axis: "x" | "y"; layouts?: readonly Layout[][]; from?: number }) {
  return (
    <g className="chart-grid">
      {scale.ticks.map(({ at }, i) => {
        if (layouts?.[i].length === 0) return null;
        const shown = layouts && layoutsAttribute(layouts[i]);
        return axis === "x" ? (
          <line key={at} x1={`${at}%`} x2={`${at}%`} y1={from ? `${from}%` : "0"} y2="100%" data-layouts={shown} />
        ) : (
          <line key={at} x1="0" x2="100%" y1={`${at}%`} y2={`${at}%`} data-layouts={shown} />
        );
      })}
    </g>
  );
}

/** A dashed line at a reference value, with a halo of page color. A vertical one can start lower, at `from`. */
export function RuleLine({ axis, at, from = 0 }: { axis: "x" | "y"; at: number; from?: number }) {
  const line = axis === "x" ? { x1: `${at}%`, x2: `${at}%`, y1: `${from}%`, y2: "100%" } : { x1: "0", x2: "100%", y1: `${at}%`, y2: `${at}%` };
  return (
    <g className="chart-rule">
      <line {...line} />
      <line {...line} />
    </g>
  );
}

/** The name of a vertical rule, at its end and kept inside the plot. */
export function RuleLabel({ at, label }: { at: number; label: string }) {
  return (
    <span className="chart-rule-label" data-axis="x" data-edge={at < 25 ? "start" : at > 75 ? "end" : undefined} style={{ left: `${at}%` }}>
      {label}
    </span>
  );
}
