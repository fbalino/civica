import type { CSSProperties } from "react";

import { ChartFigure, type FigureText } from "@/components/charts";
import { CHART_AMOUNT, CHART_AMOUNT_SOFT, CHART_SELECTED, formatChartValue, round2, type ValueFormat } from "@/lib/charts";
import shapes from "../world/geometry/world.svg";
import { hasPlace } from "../world/layout";
import { reachOf } from "../world/locator";
import { figureNotes, nameCell } from "./figure";

export interface AreaRow {
  id: string;
  label: string;
  href?: string;
  /** Draws the country's own outline instead of a square. */
  iso3?: string;
  /** More than zero, unless the place is `undrawn`. List a place without a figure in `missing`. */
  area: number;
  /** Keeps the place and its figure without a shape, and says why: "No outline held". */
  undrawn?: string;
  /** Replaces the printed figure, where the number alone would mislead: "under 1". */
  areaText?: string;
  /** Keeps a compared country's colour on the page. Not beside `selected`. */
  color?: string;
}

export interface AreaCompareProps extends FigureText {
  /** In display order. */
  rows: readonly AreaRow[];
  /** The place the others are measured against. */
  selected?: string;
  /** In columns of one width, for two or three places whose tables stand in the same columns. */
  columns?: boolean;
  /** Default: km², no decimals. */
  format?: ValueFormat;
  missing?: readonly { label: string; reason: string }[];
}

/** "48 times", "1.7 times" or "0.93 times": enough digits to be true, no more. */
export function timesText(ratio: number): string {
  const digits = ratio >= 10 ? 0 : ratio >= 1 ? 1 : 2;
  return `${formatChartValue(Number(ratio.toFixed(digits)), { digits: undefined })} times`;
}

/** The outline of a place with the frame that holds it, in units of the equal-area map. */
const outlineOf = ({ iso3 }: AreaRow) => (iso3 && hasPlace(iso3) ? { iso3, ...reachOf(iso3) } : null);

/**
 * Sizes of places on one scale, along one ground line. Countries are drawn as
 * their own outlines, from the equal-area world map; anything else is a square
 * whose surface is the figure. Names are ordinary text under each and wrap with
 * them, so every one is shown at any width.
 */
export function AreaCompare({ rows, selected, format = { unit: "km²" }, missing = [], columns = false, notes, ...text }: AreaCompareProps) {
  const shaped = rows.filter(({ undrawn }) => undrawn === undefined);
  if (shaped.length === 0 || shaped.some(({ area }) => !(area > 0) || !Number.isFinite(area))) {
    throw new RangeError("Areas must be more than zero; list the rest as missing");
  }
  const largest = Math.max(...shaped.map(({ area }) => area));
  const outlines = new Map(shaped.flatMap((row) => {
    const outline = outlineOf(row);
    return outline ? [[row.id, outline] as const] : [];
  }));
  const drawn = outlines.size === shaped.length ? [...outlines.values()] : null;
  const [across, tallest, widest] = drawn ? [drawn.reduce((sum, { width }) => sum + width, 0), Math.max(...drawn.map(({ height }) => height)), Math.max(...drawn.map(({ width }) => width))] : [0, 0, 0];
  const printed = ({ area, areaText }: AreaRow, unit?: string) => (areaText === undefined ? formatChartValue(area, { ...format, unit }) : [areaText, unit].filter(Boolean).join(" "));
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
          cells: [nameCell(row), printed(row), ...(base ? [times(row) ?? ""] : [])],
        })),
      }}
      marks={rows.map((row) => ({
        id: row.id,
        title: row.label,
        rows: [
          { label: "Area", value: printed(row, format.unit) },
          ...(base && row !== base ? [{ label: `Compared with ${base.label}`, value: times(row) as string }] : []),
        ],
      }))}
      startAt={selected}
    >
      <ul className="chart-areas" data-outlines={drawn ? "" : undefined} data-columns={columns ? "" : undefined} style={drawn ? ({ "--chart-across": across, "--chart-tallest": tallest, "--chart-widest": widest, "--chart-count": rows.length } as CSSProperties) : undefined}>
        {rows.map((row, i) => (
          <li key={row.id} data-mark={row.id} data-selected={row.id === selected ? "" : undefined} style={{ "--at": round2(i / rows.length) } as CSSProperties}>
            {row.undrawn === undefined ? <Shape outline={drawn ? outlines.get(row.id) : undefined} side={Math.sqrt(row.area / largest)} color={base === undefined ? (row.color ?? CHART_AMOUNT) : row === base ? CHART_SELECTED : CHART_AMOUNT_SOFT} /> : <span className="chart-areas__undrawn">{row.undrawn}</span>}
            <span className="chart-areas__name">{row.label}</span>
            <span className="chart-areas__value">{printed(row)}</span>
          </li>
        ))}
      </ul>
    </ChartFigure>
  );
}

function Shape({ outline, side, color }: { outline?: ReturnType<typeof outlineOf>; side: number; color: string }) {
  if (!outline) {
    return <span className="chart-areas__square" data-enter="pop" style={{ "--chart-side": round2(side * 100) / 100, "--chart-mark": color } as CSSProperties} aria-hidden="true" />;
  }
  const { iso3, x, y, width, height } = outline;
  return (
    <svg className="chart-areas__outline" data-enter="fade" viewBox={`${x} ${y} ${width} ${height}`} style={{ "--chart-wide": width, "--chart-mark": color, aspectRatio: `${width} / ${height}` } as CSSProperties} aria-hidden="true" focusable="false">
      <use href={`${shapes.src}#${iso3}`} />
    </svg>
  );
}
