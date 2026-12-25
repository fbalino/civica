import type { CSSProperties } from "react";

import { ChartFigure, type FigureText } from "@/components/charts";
import { CHART_CONTEXT, CHART_NEUTRAL, CHART_SELECTED, formatChartValue, round2, type ValueFormat } from "@/lib/charts";
import { figureNotes, nameCell } from "./figure";

export interface AreaRow {
  id: string;
  label: string;
  href?: string;
  /** More than zero. List a place without a figure in `missing`. */
  area: number;
}

export interface AreaCompareProps extends FigureText {
  /** In display order. */
  rows: readonly AreaRow[];
  /** The place the others are measured against. */
  selected?: string;
  /** Default: km², no decimals. */
  format?: ValueFormat;
  missing?: readonly { label: string; reason: string }[];
}

/** "48 times", "1.7 times" or "0.93 times": enough digits to be true, no more. */
export function timesText(ratio: number): string {
  const digits = ratio >= 10 ? 0 : ratio >= 1 ? 1 : 2;
  return `${formatChartValue(Number(ratio.toFixed(digits)), { digits: undefined })} times`;
}

/**
 * Sizes of places as squares on one scale. The surface of a square is the
 * figure, so its side grows with the square root. Names are ordinary text
 * under each square and wrap with them, so every one is shown at any width.
 */
export function AreaCompare({ rows, selected, format = { unit: "km²" }, missing = [], notes, ...text }: AreaCompareProps) {
  if (rows.some(({ area }) => !(area > 0) || !Number.isFinite(area))) {
    throw new RangeError("Areas must be more than zero; list the rest as missing");
  }
  const largest = Math.max(...rows.map(({ area }) => area));
  const base = rows.find(({ id }) => id === selected);
  const times = (row: AreaRow) => (base && row !== base ? timesText(row.area / base.area) : undefined);
  return (
    <ChartFigure
      {...text}
      notes={figureNotes(notes, missing.length > 0 && `Not drawn. ${missing.map(({ label, reason }) => `${label}: ${reason}.`).join(" ")}`)}
      table={{
        columns: [
          { label: "Place" },
          { label: format.unit ? `Area, ${format.unit}` : "Area", numeric: true },
          ...(base ? [{ label: `Compared with ${base.label} (Civica calculation)`, numeric: true }] : []),
        ],
        rows: rows.map((row) => ({
          id: row.id,
          cells: [nameCell(row), formatChartValue(row.area, { ...format, unit: undefined }), ...(base ? [times(row) ?? ""] : [])],
        })),
      }}
      marks={rows.map((row) => ({
        id: row.id,
        title: row.label,
        rows: [
          { label: "Area", value: formatChartValue(row.area, format) },
          ...(base && row !== base ? [{ label: `Compared with ${base.label}`, value: times(row) as string }] : []),
        ],
      }))}
      startAt={selected}
    >
      <ul className="chart-areas">
        {rows.map((row, i) => (
          <li key={row.id} data-mark={row.id} data-selected={row.id === selected ? "" : undefined} style={{ "--at": round2(i / rows.length) } as CSSProperties}>
            <span
              className="chart-areas__square"
              data-enter="pop"
              style={{ "--chart-side": round2(Math.sqrt(row.area / largest) * 100) / 100, "--chart-mark": base === undefined ? CHART_NEUTRAL : row === base ? CHART_SELECTED : CHART_CONTEXT } as CSSProperties}
              aria-hidden="true"
            />
            <span className="chart-areas__name">{row.label}</span>
            <span className="chart-areas__value">{formatChartValue(row.area, { ...format, unit: undefined })}</span>
          </li>
        ))}
      </ul>
    </ChartFigure>
  );
}
