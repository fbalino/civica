import type { CSSProperties, ReactNode } from "react";

import { LAYOUTS, tickLayouts, type Layout } from "@/lib/charts/labels";
import type { TickedScale } from "@/lib/charts/scales";
import { Axis, Grid, RuleLabel, RuleLine, type AxisSpec } from "./Axis";

export interface PlotRow {
  /** Also the row's mark id when the figure lists it in `marks`. */
  id: string;
  /** Name of the row. A link here is one more tab stop; in a chart of many rows, link from the table. */
  label: ReactNode;
  /** The value in words or figures, printed at the end of the row. */
  value?: ReactNode;
  /** Svg marks for the strip. Vertical centre is y = 50. */
  marks: ReactNode;
  /**
   * The row's own scale, for rows that do not share one. Its ends are printed
   * under the strip and the figure's shared axis is left out.
   */
  ends?: { start: string; end: string };
  /** The row the figure is about. */
  selected?: boolean;
}

export interface RowPlotProps {
  rows: readonly PlotRow[];
  /** One scale shared by every row. */
  x?: AxisSpec;
  /** A threshold through every row, named under the last one. It passes behind the marks, or `over` bars that would hide it. */
  rule?: { at: number; label: string; over?: boolean };
  /** Strip height in pixels. Default 24. */
  rowHeight?: number;
  /** Heading of the value column. */
  valueTitle?: string;
  /**
   * The narrow layout. `line` keeps name, strip and value on one line; `stack`
   * puts the strip under the other two, for long names. `card` is for rows so
   * tall that a scale over the first would be out of sight of its bar: every
   * row brings its own. Default `line`, or `stack` for rows with their own ends.
   */
  narrow?: "line" | "stack" | "card";
  /** Fewer ticks for the narrow layout, where every second label of `x` would leave uneven steps. */
  narrowScale?: TickedScale;
}

/** What the name and value columns can take from the strip. */
const ROW_GUTTER = { line: { narrow: 160, wide: 270 }, stack: { narrow: 0, wide: 270 }, card: { narrow: 0, wide: 270 } };

/**
 * One line per thing: name, strip, value. The strips line up, so rows on a
 * shared scale compare by eye.
 */
export function RowPlot({ rows, x, rule, rowHeight = 24, valueTitle, narrow = rows.some((row) => row.ends) ? "stack" : "line", narrowScale }: RowPlotProps) {
  const hasValues = valueTitle !== undefined || rows.some((row) => row.value !== undefined);
  const gutter = ROW_GUTTER[narrow];
  const only = (scale: TickedScale, shown: readonly Layout[]) => ({ scale, layouts: tickLayouts(scale.ticks, gutter).map((layouts) => layouts.filter((layout) => shown.includes(layout))) });
  const grids = !x || x.grid === false ? [] : narrowScale ? [only(x.scale, ["wide", "roomy"]), only(narrowScale, ["narrow"])] : [only(x.scale, LAYOUTS)];
  const scale = narrow === "card" && x ? <Axis scale={narrowScale ?? x.scale} side="bottom" gutter={gutter} /> : null;
  return (
    <div className="chart-rows" style={{ "--chart-row-h": `${rowHeight}px` } as CSSProperties}>
      <div className="chart-rows__grid" data-values={hasValues ? "" : undefined} data-narrow={narrow}>
        {x || valueTitle ? (
          <div className="chart-rows__head" aria-hidden="true">
            <div className="chart-rows__scale">
              {x?.title ? <div className="chart-axis-title">{x.title}</div> : null}
              {x ? <Axis scale={x.scale} side="top" gutter={gutter} /> : null}
            </div>
            {valueTitle ? <div className="chart-rows__value-title">{valueTitle}</div> : null}
          </div>
        ) : null}
        <ul>
          {rows.map((row, i) => (
            <Row key={row.id} row={row} order={rows.length > 1 ? i / (rows.length - 1) : 0} grids={grids} rule={rule} valueTitle={narrow === "card" ? valueTitle : undefined} scale={scale} />
          ))}
        </ul>
        {rule ? (
          <div className="chart-rows__foot" aria-hidden="true">
            <div className="chart-rows__scale"><RuleLabel at={rule.at} label={rule.label} /></div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

interface RowProps {
  row: PlotRow;
  order: number;
  grids: readonly { scale: TickedScale; layouts: Layout[][] }[];
  rule?: RowPlotProps["rule"];
  /** What a card says for itself in the narrow layout. */
  valueTitle?: string;
  scale: ReactNode;
}

function Row({ row, order, grids, rule, valueTitle, scale }: RowProps) {
  return (
    <li
      className="chart-row"
      data-mark={row.id}
      data-selected={row.selected ? "" : undefined}
      style={{ "--at": Math.round(order * 100) / 100 } as CSSProperties}
    >
      <span className="chart-row__label">{row.label}</span>
      <span className="chart-row__strip">
        <svg className="chart-svg" width="100%" height="100%" aria-hidden="true" focusable="false">
          {grids.map((grid, i) => <Grid key={i} {...grid} axis="x" />)}
          {row.ends ? <line className="chart-row__track" x1="0" x2="100%" y1="50%" y2="50%" /> : null}
          {rule && !rule.over ? <RuleLine axis="x" at={rule.at} /> : null}
          {row.marks}
          {rule?.over ? <RuleLine axis="x" at={rule.at} /> : null}
        </svg>
      </span>
      {row.value === undefined ? null : <span className="chart-row__value">{valueTitle ? <span className="chart-row__title" aria-hidden="true">{valueTitle} </span> : null}{row.value}</span>}
      {row.ends ? (
        <span className="chart-row__ends">
          <span>{row.ends.start}</span>
          <span>{row.ends.end}</span>
        </span>
      ) : null}
      {scale ? <div className="chart-row__scale">{scale}</div> : null}
    </li>
  );
}
