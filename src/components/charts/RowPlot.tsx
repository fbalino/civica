import type { CSSProperties, ReactNode } from "react";

import type { TickedScale } from "@/lib/charts/scales";
import { Axis, Grid, RuleLabel, type AxisSpec } from "./Axis";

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
  ends?: { low: string; high: string };
  /** The row the figure is about. */
  selected?: boolean;
}

export interface RowPlotProps {
  rows: readonly PlotRow[];
  /** One scale shared by every row. */
  x?: AxisSpec;
  /** A threshold through every row, named above them. */
  rule?: { at: number; label: string };
  /** Strip height in pixels. Default 24. */
  rowHeight?: number;
  /** Heading of the value column. */
  valueTitle?: string;
}

/** What the name and value columns can take from the strip in the wide layout. */
const ROW_GUTTER = { narrow: 0, wide: 270 };

/**
 * One line per thing: name, strip, value. The strips line up, so rows on a
 * shared scale compare by eye. In the narrow layout the name and the value
 * move above a full-width strip.
 */
export function RowPlot({ rows, x, rule, rowHeight = 24, valueTitle }: RowPlotProps) {
  const hasValues = valueTitle !== undefined || rows.some((row) => row.value !== undefined);
  return (
    <div className="chart-rows" style={{ "--chart-row-h": `${rowHeight}px` } as CSSProperties}>
      <div className="chart-rows__grid" data-values={hasValues ? "" : undefined}>
        {x || rule || valueTitle ? (
          <div className="chart-rows__head" data-headroom={rule ? "" : undefined} aria-hidden="true">
            <div className="chart-rows__scale">
              {x?.title ? <div className="chart-axis-title">{x.title}</div> : null}
              {x ? <Axis scale={x.scale} side="top" gutter={ROW_GUTTER} /> : null}
              {rule ? <RuleLabel at={rule.at} label={rule.label} /> : null}
            </div>
            {valueTitle ? <div className="chart-rows__value-title">{valueTitle}</div> : null}
          </div>
        ) : null}
        <ul>
          {rows.map((row) => (
            <Row key={row.id} row={row} grid={x && x.grid !== false ? x.scale : undefined} rule={rule?.at} />
          ))}
        </ul>
      </div>
    </div>
  );
}

function Row({ row, grid, rule }: { row: PlotRow; grid?: TickedScale; rule?: number }) {
  return (
    <li className="chart-row" data-mark={row.id} data-selected={row.selected ? "" : undefined}>
      <span className="chart-row__label">{row.label}</span>
      <span className="chart-row__strip">
        <svg className="chart-svg" width="100%" height="100%" aria-hidden="true" focusable="false">
          {grid ? <Grid scale={grid} axis="x" /> : null}
          {row.ends ? <line className="chart-row__track" x1="0" x2="100%" y1="50%" y2="50%" /> : null}
          {row.marks}
          {rule === undefined ? null : (
            <g className="chart-rules">
              <line x1={`${rule}%`} x2={`${rule}%`} y1="0" y2="100%" />
            </g>
          )}
        </svg>
      </span>
      {row.value === undefined ? null : <span className="chart-row__value">{row.value}</span>}
      {row.ends ? (
        <span className="chart-row__ends">
          <span>{row.ends.low}</span>
          <span>{row.ends.high}</span>
        </span>
      ) : null}
    </li>
  );
}
