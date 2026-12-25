import type { CSSProperties, ReactNode } from "react";

import { Axis } from "@/components/charts";
import { estimateTextWidth, type TickedScale } from "@/lib/charts";

/*
 * The frame of a stack of small panels that share one horizontal axis. Every
 * plot gets the same room for its own vertical scale, so a year (or a day)
 * sits at the same place in all of them. The axis is printed once above the
 * stack and once below it.
 */

/** Room for the widest vertical tick label of any panel, in pixels. Aligned figures are a little wider than the estimate. */
export function panelGutter(scales: readonly TickedScale[]): number {
  return Math.ceil(Math.max(0, ...scales.flatMap(({ ticks }) => ticks.map(({ label }) => estimateTextWidth(label)))) * 1.12) + 10;
}

export function PanelStack({ scale, gutter, title, children }: { scale: TickedScale; gutter: number; title?: string; children: ReactNode }) {
  const axis = (side: "top" | "bottom") => (
    <div className="time-panels__scale" data-side={side}>
      <div className="time-panels__axis">
        <div>
          {title && side === "top" ? <div className="chart-axis-title" aria-hidden="true">{title}</div> : null}
          <Axis scale={scale} side={side} gutter={{ narrow: gutter, wide: gutter }} />
        </div>
      </div>
    </div>
  );
  return (
    <div className="time-panels" style={{ "--time-gutter": `${gutter}px` } as CSSProperties}>
      <div className="time-panels__grid">
        {axis("top")}
        {children}
        {axis("bottom")}
      </div>
    </div>
  );
}

export interface PanelProps {
  title: ReactNode;
  /** Publisher, scale and direction, in quieter lines under the title. */
  details?: ReactNode;
  /** The value the panel ends on. */
  aside?: ReactNode;
  /** `names`: the aside is a list set beside the line ends. */
  asideKind?: "value" | "names";
  headroom?: boolean;
  children: ReactNode;
}

export function Panel({ title, details, aside, asideKind = "value", headroom = false, children }: PanelProps) {
  return (
    <div className="time-panel" data-aside={asideKind} data-headroom={headroom ? "" : undefined}>
      <div className="time-panel__head">
        <div className="time-panel__title">{title}</div>
        {details}
      </div>
      <div className="time-panel__plot">{children}</div>
      {aside ? <div className="time-panel__aside">{aside}</div> : null}
    </div>
  );
}
