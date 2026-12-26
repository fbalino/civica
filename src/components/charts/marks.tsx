import type { CSSProperties, ReactNode } from "react";

import { CHART_NEUTRAL, needsEdge, type RampPaint } from "@/lib/charts/palette";
import { round2 } from "@/lib/charts/measure";

/*
 * Marks. All positions are plot units (0 to 100), straight from a scale; all
 * sizes are pixels. Every mark except PlotLabel goes in the children of `Plot`
 * or the `marks` of a `RowPlot` row.
 *
 * `mark` ties a drawing to an entry of the figure's `marks`: the reader's
 * pointer finds it, arrow keys visit it, and it is highlighted while it is
 * read. Several drawings may share one id (a party's seats, or one year in
 * every panel).
 *
 * `at` is the mark's place in the order the figure draws itself, from 0 to 1.
 * Rows of a `RowPlot` pass theirs on, so marks in a row need none.
 */

const pct = (value: number) => `${round2(value)}%`;

interface MarkProps {
  mark?: string;
  /** A `--chart-*` role, or a sourced party color. Default: the neutral mark. */
  color?: string;
  at?: number;
}

/** Marks a color one of the pages would lose, so that charts.css can give it an edge or lift it. Only the marks that need it carry the attribute. */
const edge = (color: string | undefined) => (needsEdge(color) ? { "data-edge": "" } : null);
const order = (at?: number) => (at === undefined ? undefined : ({ "--at": round2(at) } as CSSProperties));

/** A line from `linePath`. Stops at gaps; its width does not stretch. */
export function PlotLine({ d, color = CHART_NEUTRAL, mark, at, quiet = false }: MarkProps & {
  d: string;
  /** Thinner, for series that only give context. */
  quiet?: boolean;
}) {
  if (!d) return null;
  return (
    <svg className="chart-stretch" viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%">
      <path className={quiet ? "chart-line chart-line--quiet" : "chart-line"} d={d} stroke={color} data-mark={mark} {...edge(color)} style={{ ...order(at), "--chart-mark": color } as CSSProperties} />
    </svg>
  );
}

/** A filled shape from `bandPath`, such as a published interval over time. Fades in after the lines it belongs to. */
export function PlotArea({ d, color = CHART_NEUTRAL, mark, at = 1, wash = false }: MarkProps & {
  d: string;
  /** Tinted, so lines and other areas stay visible through it. */
  wash?: boolean;
}) {
  if (!d) return null;
  return (
    <svg className="chart-stretch" viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%">
      <path className={wash ? "chart-area chart-area--wash" : "chart-area"} d={d} fill={color} data-mark={mark} style={order(at)} />
    </svg>
  );
}

export interface PlotDotProps extends MarkProps {
  x: number;
  y?: number;
  /** Position in the narrow layout, when it differs, as in a swarm worked out for each width. */
  yNarrow?: number;
  /** Radius in pixels. Default 5. */
  r?: number;
  /** Radius in the narrow layout, when that is tighter. */
  rNarrow?: number;
  /** An outline, for an earlier value or an estimate. */
  hollow?: boolean;
  /** The one country or point the figure is about. Stays bright when others quiet down. */
  selected?: boolean;
  /** Compact ramp paint from `rampPaint()` — avoids repeating `color-mix()` strings in HTML. */
  paint?: RampPaint;
}

/** A value. Carries a ring of page color so that crossing marks stay apart. */
export function PlotDot({ x, y = 50, yNarrow, r = 5, rNarrow, color = CHART_NEUTRAL, paint, mark, at, hollow = false, selected = false }: PlotDotProps) {
  const resolvedColor = paint && "color" in paint ? paint.color : color;
  const style = {
    ...(paint && "segment" in paint
      ? paint.weight === undefined
        ? null
        : { "--p": `${paint.weight}%` }
      : { "--chart-mark": resolvedColor }),
    ...order(at),
    ...(yNarrow === undefined ? null : { "--chart-cy-narrow": pct(yNarrow) }),
    ...(rNarrow === undefined ? null : { "--chart-r-narrow": `${rNarrow}px` }),
  } as CSSProperties;
  // Only what applies: a page of two hundred dots carries every empty attribute two hundred times.
  const flags = {
    ...(paint && "segment" in paint ? { "data-s": paint.segment } : edge(resolvedColor)),
    ...(yNarrow === undefined ? null : { "data-shifts": "" }),
    ...(rNarrow === undefined ? null : { "data-shrinks": "" }),
    ...(selected ? { "data-selected": "" } : null),
  };
  return (
    <circle
      className={hollow ? "chart-dot chart-dot--hollow" : "chart-dot"}
      cx={pct(x)}
      cy={pct(y)}
      r={r}
      style={style}
      data-mark={mark}
      {...flags}
    />
  );
}

/** A value nobody has measured yet, such as a forecast. Never the shape of a measurement. */
export function PlotDiamond({ x, y = 50, r = 6, color = CHART_NEUTRAL, mark, at, hollow = false }: Omit<PlotDotProps, "yNarrow" | "rNarrow">) {
  const style = { "--chart-mark": color, ...order(at) } as CSSProperties;
  return (
    <svg x={pct(x)} y={pct(y)} overflow="visible">
      <path className={hollow ? "chart-dot chart-dot--hollow" : "chart-dot"} d={`M0 ${-r}L${r} 0L0 ${r}L${-r} 0Z`} style={style} data-mark={mark} />
    </svg>
  );
}

export interface PlotBarProps extends MarkProps {
  /** Two edges. A bar for an amount starts at the scale's zero, and grows from `x0`. */
  x0: number;
  x1: number;
  y0?: number;
  y1?: number;
  /** Fixed thickness in pixels, centred between y0 and y1. */
  thickness?: number;
  /** `outline`: recorded as absent, or not settled. Default `fill`. */
  look?: "fill" | "outline";
}

/** A bar, a segment, an interval or a tile. Touching bars keep a gap of page color. */
export function PlotBar({ x0, x1, y0 = 0, y1 = 100, thickness, color, mark, at, look = "fill" }: PlotBarProps) {
  const [left, right] = [Math.min(x0, x1), Math.max(x0, x1)];
  const [top, bottom] = [Math.min(y0, y1), Math.max(y0, y1)];
  if (right - left <= 0 || bottom - top <= 0) return null;
  const vertical =
    thickness === undefined
      ? { y: pct(top), height: pct(bottom - top) }
      : { y: pct((top + bottom) / 2), height: thickness, transform: `translate(0 ${round2(-thickness / 2)})` };
  return (
    <rect
      className={`chart-bar chart-bar--${look}`}
      x={pct(left)}
      width={pct(right - left)}
      {...vertical}
      fill={look === "fill" ? (color ?? CHART_NEUTRAL) : undefined}
      data-mark={mark}
      data-from={x0 > x1 ? "end" : undefined}
      {...edge(color)}
      style={color && (look === "outline" || needsEdge(color)) ? ({ ...order(at), "--chart-mark": color } as CSSProperties) : order(at)}
    />
  );
}

/**
 * An invisible full-height stop at one x, for charts read by date or category.
 * It becomes the crosshair while its mark is read. Give one per x value; repeat
 * the same ids in every panel of a set of small multiples.
 */
export function PlotAnchor({ x, mark }: { x: number; mark: string }) {
  return <line className="chart-anchor" x1={pct(x)} x2={pct(x)} y1="0" y2="100%" data-mark={mark} />;
}

export interface PlotLabelProps {
  x: number;
  y: number;
  yNarrow?: number;
  /** Pixel offsets from the position, as returned by `placeLabels`. */
  dx?: number;
  dy?: number;
  align?: "start" | "center" | "end";
  /** Quieter text, for labels that only support others. */
  soft?: boolean;
  /** The color of the mark this text is printed on. Picks a readable ink in both themes. */
  onFill?: string;
  /** Page color behind the words: `page` hides a line that passes there, `wash` fades a crowd of context marks. */
  ground?: "page" | "wash";
  /** Hide in the narrow layout. The name must then be in the legend, the notes or the reading. */
  wideOnly?: boolean;
  children: ReactNode;
}

/** Text at a position. Goes in the `labels` of `Plot`; it is HTML, so it never scales. */
export function PlotLabel({ x, y, yNarrow, dx = 0, dy = 0, align = "center", soft = false, onFill, ground, wideOnly = false, children }: PlotLabelProps) {
  const style = {
    left: pct(x),
    "--chart-y": pct(y),
    "--chart-y-narrow": pct(yNarrow ?? y),
    "--chart-dx": `${dx}px`,
    "--chart-dy": `${dy}px`,
    ...(onFill ? { "--chart-fill": onFill } : null),
  } as CSSProperties;
  return (
    <span className="chart-label" data-align={align} data-ink={soft ? "soft" : undefined} data-on-fill={onFill ? "" : undefined} data-ground={ground} {...edge(onFill)} data-wide-only={wideOnly ? "" : undefined} style={style}>
      {children}
    </span>
  );
}

/**
 * The no-data hatch as an svg pattern, for maps and other free-form drawings:
 * put it in the svg and use `fill="url(#id)"`. `scale` is how many units of the
 * drawing one pixel takes, so that the lines look the same at any zoom.
 */
export function HatchPattern({ id, scale = 1 }: { id: string; scale?: number }) {
  return (
    <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform={`scale(${round2(scale)}) rotate(45)`}>
      <rect className="chart-hatch-ground" width="6" height="6" />
      <line className="chart-hatch-line" x1="0" y1="0" x2="0" y2="6" />
    </pattern>
  );
}
