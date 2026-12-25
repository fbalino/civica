import type { CSSProperties, ReactNode } from "react";

import { spreadLabels, tickLayouts } from "@/lib/charts/labels";
import { CHART_TEXT, estimateTextWidth, round2 } from "@/lib/charts/measure";
import type { TickedScale } from "@/lib/charts/scales";
import { Axis, Grid, RuleLabel, RuleLine, type AxisSpec, type Gutter } from "./Axis";

/** A labelled reference: a threshold, a majority, a published average. */
export interface PlotRule {
  axis: "x" | "y";
  /** Plot units. */
  at: number;
  /** Its name and number. */
  label: string;
}

/** A stretch of the x axis shaded behind the marks. */
export interface PlotSpan {
  from: number;
  to: number;
  label?: string;
  /** `missing`: the publisher has nothing here. `period`: context the reader needs. */
  kind: "missing" | "period";
}

/** A name set at the right-hand end of a line. */
export interface EndLabel {
  key: string;
  label: string;
  /** Where the line ends, in plot units. */
  y: number;
  color: string;
  /** Said in the narrow layout instead, when the whole label would wrap. */
  short?: string;
}

export interface PlotProps {
  /** Plot height in pixels, without axes. */
  height: number;
  /** Height in the narrow layout, when dots need more room. */
  heightNarrow?: number;
  x?: AxisSpec;
  y?: AxisSpec;
  rules?: readonly PlotRule[];
  spans?: readonly PlotSpan[];
  endLabels?: readonly EndLabel[];
  /** Room left of the plot, in pixels. Give plots in a stack the same, so that they line up. Default: what the y axis needs. */
  start?: number | Gutter;
  /** Panel heading, for small multiples. */
  title?: ReactNode;
  /** `PlotLabel`s, drawn over the marks. */
  labels?: ReactNode;
  /** Svg marks. */
  children: ReactNode;
}

const GUTTER_GAP = 8;
/** Widest an end label gets before it wraps, in pixels. */
export const END_LABEL_MAX = { wide: 170, narrow: 92 } as const;
/** Between the last line of one end label and the first of the next, when any of them wraps. */
const END_LABEL_GAP = 5;

/** Room beside a plot for the widest vertical tick label of any of these scales, in pixels. */
export const axisGutter = (...scales: readonly TickedScale[]): number =>
  Math.max(0, ...scales.flatMap(({ ticks }) => ticks.map(({ label }) => estimateTextWidth(label)))) + GUTTER_GAP;

/** Height a stack of end labels needs when each may wrap at `maxWidth`. */
export function endStack(labels: readonly string[], maxWidth: number): number {
  const lines = labels.map((label) => linesOf(label, maxWidth));
  const gap = lines.some((count) => count > 1) ? END_LABEL_GAP : 0;
  return lines.reduce((sum, count) => sum + count * CHART_TEXT.line + gap, 0);
}

const linesOf = (label: string, maxWidth: number) => Math.ceil((estimateTextWidth(label) * 1.05) / maxWidth);

/** Positions of end labels that may wrap at `maxWidth`, and the room they need. */
function endLayout(labels: readonly EndLabel[], height: number, maxWidth: number) {
  const gap = labels.some(({ label }) => linesOf(label, maxWidth) > 1) ? END_LABEL_GAP : 0;
  const centres = spreadLabels(
    labels.map(({ key, label, y }) => ({ key, at: (y / 100) * height, size: linesOf(label, maxWidth) * CHART_TEXT.line + gap })),
    height,
  );
  const widest = Math.max(0, ...labels.map(({ label }) => estimateTextWidth(label)));
  return {
    room: Math.min(maxWidth, widest),
    y: (key: string) => round2(((centres.get(key) as number) / height) * 100),
  };
}

const LEADER = 14;

/**
 * A drawing area with its axes. Fills whatever width it is given; positions
 * inside are plot units from a scale, so nothing needs to know that width.
 */
export function Plot({
  height,
  heightNarrow = height,
  x,
  y,
  rules = [],
  spans = [],
  endLabels = [],
  start = y ? axisGutter(y.scale) : 0,
  title,
  labels,
  children,
}: PlotProps) {
  const wide = endLayout(endLabels, height, END_LABEL_MAX.wide);
  const narrow = endLayout(endLabels.map(({ short, ...rest }) => ({ ...rest, label: short ?? rest.label })), heightNarrow, END_LABEL_MAX.narrow);
  const room = typeof start === "number" ? { narrow: start, wide: start } : start;
  const gutter = (room: number) => (endLabels.length > 0 ? room + LEADER + 4 : 0);
  const style = {
    "--chart-h": `${height}px`,
    "--chart-h-narrow": `${heightNarrow}px`,
    "--chart-start-wide": `${room.wide}px`,
    "--chart-start-narrow": `${room.narrow}px`,
    "--chart-end": `${gutter(wide.room)}px`,
    "--chart-end-narrow": `${gutter(narrow.room)}px`,
  } as CSSProperties;
  const topRules = rules.some((rule) => rule.axis === "x") || spans.some((span) => span.label);

  const gutters = { narrow: room.narrow + gutter(narrow.room), wide: room.wide + gutter(wide.room) };

  return (
    <div className="chart-plot" style={style}>
      {title ? <div className="chart-plot__title">{title}</div> : null}
      {y?.title ? <div className="chart-axis-title" aria-hidden="true">{y.title}</div> : null}
      <div className="chart-plot__frame" data-headroom={topRules ? "" : undefined}>
        {y ? <Axis scale={y.scale} side="left" /> : null}
        <div className="chart-plot__area">
          {spans.map((span) => (
            <div
              key={`${span.kind} ${span.from}`}
              className="chart-span"
              data-kind={span.kind}
              style={{ left: `${span.from}%`, width: `${round2(span.to - span.from)}%` }}
              aria-hidden="true"
            >
              {span.label ? <span className="chart-span__label">{span.label}</span> : null}
            </div>
          ))}
          <svg className="chart-svg" width="100%" height="100%" aria-hidden="true" focusable="false">
            {y && y.grid !== false ? <Grid scale={y.scale} axis="y" /> : null}
            {x?.grid ? <Grid scale={x.scale} axis="x" layouts={tickLayouts(x.scale.ticks, gutters)} /> : null}
            {children}
            {rules.map(({ axis, at, label }) => <RuleLine key={label} axis={axis} at={at} />)}
          </svg>
          <div className="chart-labels" aria-hidden="true">
            {rules.map(({ axis, at, label }) =>
              axis === "x" ? (
                <RuleLabel key={label} at={at} label={label} />
              ) : (
                <span key={label} className="chart-rule-label" data-axis="y" style={{ top: `${at}%` }}>{label}</span>
              ),
            )}
            {labels}
          </div>
          {endLabels.map(({ key, label, short, y: at, color }) => (
            <EndLabelMark key={key} label={label} short={short} color={color} from={at} wide={wide.y(key)} narrow={narrow.y(key)} />
          ))}
        </div>
      </div>
      {x ? (
        <div className="chart-plot__below">
          <Axis scale={x.scale} side="bottom" gutter={gutters} />
          {x.title ? <div className="chart-axis-title" aria-hidden="true">{x.title}</div> : null}
        </div>
      ) : null}
    </div>
  );
}

function EndLabelMark({ label, short, color, from, wide, narrow }: { label: string; short?: string; color: string; from: number; wide: number; narrow: number }) {
  const leader = (to: number, layout: "wide" | "narrow") => (
    <svg className="chart-leader" data-layout={layout} width={LEADER} height="100%" aria-hidden="true" focusable="false">
      <line x1="2" x2={LEADER - 2} y1={`${from}%`} y2={`${to}%`} stroke={color} />
    </svg>
  );
  return (
    <>
      {leader(wide, "wide")}
      {leader(narrow, "narrow")}
      <span
        className="chart-end-label"
        style={{ "--chart-y": `${wide}%`, "--chart-y-narrow": `${narrow}%` } as CSSProperties}
        aria-hidden="true"
      >
        {short ? <><span className="chart-layer" data-layouts="wide roomy">{label}</span><span className="chart-layer" data-layouts="narrow">{short}</span></> : label}
      </span>
    </>
  );
}
