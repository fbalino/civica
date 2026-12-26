import type { ReactNode } from "react";

import { ChartFigure, PlotBar, RowPlot, type RowPlotProps, type FigureText } from "@/components/charts";
import { CHART_AMOUNT, CHART_AMOUNT_SOFT, CHART_SELECTED, formatChartValue, linearScale, niceTicks, type ValueFormat } from "@/lib/charts";
import { figureNotes, nameCell, tickFormat } from "./figure";

export interface BarRow {
  id: string;
  label: string;
  href?: string;
  /** Null when nothing is recorded; say why in `absence`. */
  value: number | null;
  absence?: string;
}

export interface BarListProps extends FigureText {
  /** What the bars measure, with the unit. Heads the axis and the value column. */
  measure: string;
  /** What the rows are, for the table: "Country", "Party". */
  rowName: string;
  /** In display order. */
  rows: readonly BarRow[];
  format?: ValueFormat;
  /**
   * The count every bar is part of. Bars then run to it, the rest of each stays
   * an open outline, and values read "6 of 194". Rows with another base belong
   * in another figure.
   */
  outOf?: number;
  /** A reference value through all rows. Its label carries its number. */
  rule?: { value: number; label: string };
  /** Draw only the first rows, and the selected one. The table keeps them all. */
  limit?: number;
  selected?: string;
}

/** A sorted list with bars. Every bar starts at zero. */
export function BarList({ measure, rowName, rows, format, outOf, rule, limit = rows.length, selected, notes, about, ...text }: BarListProps) {
  const amounts = rows.flatMap(({ value }) => (value === null ? [] : [value]));
  if (outOf !== undefined && amounts.some((amount) => amount < 0 || amount > outOf)) {
    throw new RangeError("A part cannot be below zero or above the count it is part of");
  }
  const reach = [...amounts, rule?.value ?? 0, 0];
  const scale =
    outOf === undefined
      ? linearScale({ domain: [Math.min(...reach), Math.max(...reach) || 1], nice: true, ticks: 4, format: format?.unit === "%" ? tickFormat(format) : undefined })
      : linearScale({ domain: [0, outOf], ticks: [...niceTicks(0, outOf, 4).filter((tick) => tick < outOf), outOf] });
  const drawn = rows.filter(({ id }, i) => i < limit || id === selected);
  const valueText = ({ value }: BarRow) =>
    value === null
      ? "No value"
      : outOf === undefined
        ? formatChartValue(value, format)
        : `${formatChartValue(value)} of ${formatChartValue(outOf)}`;
  /** Where one row is the subject, the others step back. */
  const colorOf = ({ id }: BarRow) => (drawn.some((row) => row.id === selected) ? (id === selected ? CHART_SELECTED : CHART_AMOUNT_SOFT) : CHART_AMOUNT);
  const absent = rows.filter(({ value }) => value === null);
  const at: RowPlotProps["rule"] = rule && { at: scale(rule.value), label: rule.label, over: true };
  return (
    <ChartFigure
      {...text}
      notes={figureNotes(
        notes,
        drawn.length < rows.length && `Drawn here: ${drawn.length} of ${rows.length}. The table has them all.`,
        absent.length > 0 && absent.map(({ label, absence = "no value on record" }) => `${label}: ${absence}.`).join(" "),
      )}
      about={figureNotes(
        about,
        outOf !== undefined && "The open part of a bar is what is missing.",
      )}
      table={{
        columns: [
          { label: rowName },
          { label: measure, numeric: true },
          ...(outOf === undefined ? [] : [{ label: "Missing", numeric: true }, { label: "Share (Civica calculation)", numeric: true }]),
        ],
        rows: rows.map((row) => ({
          id: row.id,
          cells: [
            nameCell(row),
            valueText(row),
            ...(outOf === undefined
              ? []
              : row.value === null
                ? ["", ""]
                : [formatChartValue(outOf - row.value), formatChartValue((row.value / outOf) * 100, { digits: 1, unit: "%" })]),
          ],
        })),
      }}
    >
      <div className="chart-bars">
        <RowPlot
          x={{ scale, title: measure, grid: outOf === undefined }}
          rule={at}
          rows={drawn.map((row) => ({
            id: row.id,
            label: row.label,
            value: valueText(row),
            selected: row.id === selected,
            marks: row.value === null ? null : (
              <>
                {outOf === undefined ? null : <PlotBar x0={0} x1={100} thickness={BAR} look="outline" />}
                <PlotBar x0={scale(0)} x1={scale(row.value)} thickness={BAR} color={colorOf(row)} />
              </>
            ),
          }))}
        />
      </div>
    </ChartFigure>
  );
}

const BAR = 12;

/**
 * The same bar inside a cell of a `DataTable`, under the figure it draws. For
 * tables that stay tables, such as rankings and coverage reports. Give every
 * cell of a column the same `max`.
 */
export function BarCell({ value, max, open = false, color = CHART_AMOUNT, children }: {
  value: number | null;
  /** The end of the track: the column's largest value, or the count it is part of. */
  max: number;
  /** Outline the rest of the track, for coverage. */
  open?: boolean;
  /** The color a compared country or a publisher keeps on the page. */
  color?: string;
  /** The value in words or figures. The bar itself is hidden from assistive technology. */
  children: ReactNode;
}) {
  return (
    <span className="chart-bar-cell chart-bars">
      <span>{children}</span>
      {value === null ? null : (
        <svg className="chart-svg" width="100%" height="8" aria-hidden="true" focusable="false">
          {open ? <PlotBar x0={0} x1={100} thickness={6} look="outline" /> : null}
          <PlotBar x0={0} x1={Math.min(100, (Math.max(0, value) / max) * 100)} thickness={6} color={color} />
        </svg>
      )}
    </span>
  );
}
