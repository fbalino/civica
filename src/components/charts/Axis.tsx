import type { CSSProperties } from "react";

import { EDGE_TICK, fittingTicks } from "@/lib/charts/labels";
import { LAYOUT_WIDTH } from "@/lib/charts/measure";
import type { TickedScale } from "@/lib/charts/scales";

export interface AxisSpec {
  scale: TickedScale;
  /** What the numbers are, with their unit. Omit only when the ticks say it themselves, as years do. */
  title?: string;
  /** Draw gridlines at the ticks. Default: on for y, off for x. */
  grid?: boolean;
}

export interface AxisProps {
  scale: TickedScale;
  side: "top" | "bottom" | "left";
  /** Width taken beside a horizontal axis by other parts of the chart, in pixels, per layout. */
  gutter?: { narrow: number; wide: number };
}

/**
 * Tick labels along one side of a plot, set in HTML at their own size.
 * Horizontal labels that would collide are dropped evenly, by as many as each
 * layout needs. Both ends keep theirs, and the gridlines all stay.
 */
export function Axis({ scale, side, gutter = { narrow: 0, wide: 0 } }: AxisProps) {
  const horizontal = side !== "left";
  const kept = {
    narrow: fittingTicks(scale.ticks, LAYOUT_WIDTH.narrow - gutter.narrow),
    wide: fittingTicks(scale.ticks, LAYOUT_WIDTH.wide - gutter.wide),
    roomy: fittingTicks(scale.ticks, LAYOUT_WIDTH.roomy - gutter.wide),
  };
  const layoutsOf = (i: number) => (["narrow", "wide", "roomy"] as const).filter((layout) => kept[layout].includes(i));
  return (
    <div className="chart-axis" data-side={side} aria-hidden="true">
      {scale.ticks.map((tick, i) => {
        const layouts = horizontal ? layoutsOf(i) : [];
        if (horizontal && layouts.length === 0) return null;
        const style: CSSProperties = horizontal ? { left: `${tick.at}%` } : { top: `${tick.at}%` };
        const edge = !horizontal ? undefined : tick.at < EDGE_TICK ? "start" : tick.at > 100 - EDGE_TICK ? "end" : undefined;
        return (
          <span
            key={`${tick.at} ${tick.label}`}
            className="chart-tick"
            data-edge={edge}
            data-layouts={horizontal && layouts.length < 3 ? layouts.join(" ") : undefined}
            style={style}
          >
            {tick.label}
          </span>
        );
      })}
    </div>
  );
}

/** Hairlines at a scale's ticks. Goes inside the plot's svg, before the marks. */
export function Grid({ scale, axis }: { scale: TickedScale; axis: "x" | "y" }) {
  return (
    <g className="chart-grid">
      {scale.ticks.map(({ at }) =>
        axis === "x" ? (
          <line key={at} x1={`${at}%`} x2={`${at}%`} y1="0" y2="100%" />
        ) : (
          <line key={at} x1="0" x2="100%" y1={`${at}%`} y2={`${at}%`} />
        ),
      )}
    </g>
  );
}

/** The name of a vertical rule, kept inside the plot at either end. */
export function RuleLabel({ at, label }: { at: number; label: string }) {
  return (
    <span className="chart-rule-label" data-axis="x" data-edge={at < 25 ? "start" : at > 75 ? "end" : undefined} style={{ left: `${at}%` }}>
      {label}
    </span>
  );
}
