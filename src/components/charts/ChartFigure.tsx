import { useId, type ReactNode } from "react";

import { DataValueState } from "@/components/DataValueState";
import { DataTable } from "@/components/editorial/DataTable";
import type { DataValueStatus } from "@/lib/data/value-state";
import { ChartReadout, type ChartMark } from "./ChartReadout";

/** Everything the drawing shows, as cells. The first cell of a row names it. */
export interface ChartTable {
  columns: readonly { label: string; numeric?: boolean }[];
  rows: readonly { id: string; cells: readonly ReactNode[] }[];
}

/** Why there is nothing to draw, in the site's data-state vocabulary. */
export interface ChartAbsence {
  status: Exclude<DataValueStatus, "observed" | "disputed">;
  /** A sentence for readers: what is absent and why. */
  reason: ReactNode;
}

interface FigureFrame {
  id?: string;
  /** The finding, as a sentence. For an absent chart, what it would show. */
  title: string;
  headingLevel?: 2 | 3 | 4;
  /** What is plotted, in which unit, and how to read it. */
  description: ReactNode;
  /**
   * Publisher, release and terms. Pass the caller's `<SourceDot>` and, where a
   * number is Civica arithmetic, `<ValueOriginNote>`: the file that renders
   * them stays the one registered for publisher attribution.
   */
  source: ReactNode;
}

interface DrawnFigure {
  legend?: ReactNode;
  /** Limits a reader must know: what is missing, left out or unnamed. */
  notes?: ReactNode;
  /** The full text equivalent, or a link to one already on the page. */
  table: ChartTable | { href: string; label: string };
  /** What a reader can point at, in reading order. Omit for a static chart. */
  marks?: readonly ChartMark[];
  /** Fade everything else while one mark is read. For parts of a whole and dense dots. */
  dimOthers?: boolean;
  children: ReactNode;
  absence?: undefined;
}

interface AbsentFigure {
  absence: ChartAbsence;
  children?: undefined;
}

export type ChartFigureProps = FigureFrame & (DrawnFigure | AbsentFigure);

/**
 * The frame every chart lives in: finding, explanation, drawing, source and
 * table. It also carries the one interaction all charts share, so a form only
 * draws marks and lists them.
 */
export function ChartFigure(props: ChartFigureProps) {
  const { id, title, headingLevel = 3, description, source } = props;
  const base = useId();
  const titleId = `${base}title`;
  const Heading = `h${headingLevel}` as const;
  return (
    <figure className="chart-figure" id={id} aria-labelledby={titleId}>
      <Heading className="chart-figure__title" id={titleId}>{title}</Heading>
      <div className="chart-figure__description">{description}</div>
      {props.absence ? (
        <div className="chart-absence">
          <DataValueState status={props.absence.status} />
          <div className="chart-absence__reason">{props.absence.reason}</div>
        </div>
      ) : (
        <>
          {props.legend}
          {props.marks && props.marks.length > 0 ? (
            <ChartReadout label={title} marks={props.marks} dimOthers={props.dimOthers}>
              {props.children}
            </ChartReadout>
          ) : (
            <div className="chart-stage">{props.children}</div>
          )}
          {props.notes ? <div className="chart-figure__notes">{props.notes}</div> : null}
        </>
      )}
      <figcaption className="chart-figure__source">{source}</figcaption>
      {props.absence ? null : "href" in props.table ? (
        <div className="chart-figure__table-link">
          <a href={props.table.href}>{props.table.label}</a>
        </div>
      ) : (
        <TableEquivalent table={props.table} labelledBy={titleId} />
      )}
    </figure>
  );
}

function TableEquivalent({ table, labelledBy }: { table: ChartTable; labelledBy: string }) {
  const align = (column: number) => (table.columns[column]?.numeric ? "" : undefined);
  return (
    <details className="chart-figure__table">
      <summary>Show this chart as a table</summary>
      <DataTable aria-labelledby={labelledBy}>
        <thead>
          <tr>
            {table.columns.map((column, i) => (
              <th key={column.label} scope="col" data-numeric={align(i)}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id}>
              {row.cells.map((cell, i) =>
                i === 0 ? (
                  <th key={i} scope="row">{cell}</th>
                ) : (
                  <td key={i} data-numeric={align(i)}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </DataTable>
    </details>
  );
}
