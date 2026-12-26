import { useId, type ReactNode } from "react";

import { DataValueState } from "@/components/DataValueState";
import { Table } from "@/components/editorial/DataTable";
import type { DataValueStatus } from "@/lib/data/value-state";
import { Disclosure } from "@/components/editorial/Disclosure";
import { InfoNote } from "@/components/sources/InfoNote";
import { ChartArrival } from "./arrival";
import { ChartReadout } from "./ChartReadout";
import type { ChartMark } from "./ReadoutBubble";

/** Everything the drawing shows, as cells. The first cell of a row names it. */
export interface ChartTable {
  /** Its own name, where several figures of a page can carry the same title. */
  caption?: string;
  columns: readonly { label: string; numeric?: boolean }[];
  rows: readonly { id: string; cells: readonly ReactNode[] }[];
}

/** Why there is nothing to draw, in the site's data-state vocabulary. */
export interface ChartAbsence {
  status: Exclude<DataValueStatus, "observed" | "disputed">;
  /** A sentence for readers: what is absent and why. */
  reason: ReactNode;
}

/** What a caller writes for any figure. The forms add the drawing, its key, its limits and its table. */
export interface FigureText {
  id?: string;
  /** The finding, as a sentence. For an absent chart, what it would show. */
  title: string;
  /** Stands in for `title` in the heading where the finding follows a switch in the figure. */
  heading?: ReactNode;
  headingLevel?: 2 | 3 | 4;
  /** What is plotted, in which unit, and how to read it. */
  description: ReactNode;
  /**
   * Publisher, release and terms. Pass the caller's `<SourceDot>` and, where a
   * number is Civica arithmetic, `<ValueOriginNote>`: the file that renders
   * them stays the one registered for publisher attribution.
   */
  source: ReactNode;
  /** Limits that change how a number is read (missing years, broken line, forecast, clipped axis). Kept short and visible. */
  notes?: ReactNode;
  /** Definitions, calculations, interval explanations, and method links held one press away behind the info button. */
  about?: ReactNode;
  /** Accessible name and heading for the `about` info popover. Defaults to "About this chart". */
  aboutLabel?: string;
  /**
   * When the drawing builds itself. `in-view`, the default, is the first time
   * it scrolls into sight. Use `on-load` for the figure a page opens with.
   */
  arrival?: "in-view" | "on-load";
  /** The words stand beside the drawing on a wide page, as in `FigureSection`. */
  beside?: boolean;
  /** The figure a page or a long section opens with: a larger title, and the explanation beside it across the page. */
  lead?: boolean;
}

interface DrawnFigure {
  legend?: ReactNode;
  /** The full text equivalent, or a link to one already on the page. */
  table: ChartTable | { href: string; label: string };
  /** What a reader can point at, in reading order. Omit for a static chart. */
  marks?: readonly ChartMark[];
  /** Id of the mark the keyboard starts from, when the figure is about one. */
  startAt?: string;
  /** Fade everything else while one mark is read. For parts of a whole and dense dots. */
  dimOthers?: boolean;
  /**
   * What belongs to the figure and has no place on its axes, such as people
   * without a start date. It stands under the drawing, out of the pointer's way.
   */
  offChart?: ReactNode;
  /** The children bring their own `ChartReadout`, because readers can change what is drawn. */
  ownStage?: boolean;
  children: ReactNode;
  absence?: undefined;
}

interface AbsentFigure {
  absence: ChartAbsence;
  children?: undefined;
}

export type ChartFigureProps = FigureText & (DrawnFigure | AbsentFigure);

/**
 * The frame every chart lives in: finding, explanation, drawing, source and
 * table. It also carries the one interaction all charts share, so a form only
 * draws marks and lists them.
 */
export function ChartFigure(props: ChartFigureProps) {
  const { id, title, heading, headingLevel = 3, description, source, notes, about, aboutLabel = "About this chart", arrival, beside = false, lead = false } = props;
  const base = useId();
  const titleId = `${base}title`;
  const Heading = `h${headingLevel}` as const;
  const onLoad = arrival === "on-load";
  return (
    <figure className="chart-figure" id={id} aria-labelledby={titleId} data-beside={beside ? "" : undefined} data-lead={lead ? "" : undefined}>
      <Heading className="chart-figure__title" id={titleId}>{heading ?? title}</Heading>
      <div className="chart-figure__description">{description}</div>
      {props.absence ? (
        <Absence {...props.absence} />
      ) : (
        <>
          {props.legend}
          {props.ownStage ? (
            props.children
          ) : props.marks && props.marks.length > 0 ? (
            <ChartReadout label={title} marks={props.marks} startAt={props.startAt} dimOthers={props.dimOthers} onLoad={onLoad} linked={"href" in props.table}>
              {props.children}
            </ChartReadout>
          ) : (
            <ChartArrival className="chart-stage" onLoad={onLoad}>{props.children}</ChartArrival>
          )}
          {props.offChart ? <div className="chart-figure__off">{props.offChart}</div> : null}
        </>
      )}
      {notes ? <div className="chart-figure__notes">{notes}</div> : null}
      <div className="chart-figure__foot">
        <figcaption className="chart-figure__source">{source}</figcaption>
        {about ? <InfoNote label={aboutLabel}>{about}</InfoNote> : null}
        {props.absence ? null : "href" in props.table ? (
          <div className="chart-figure__table-link">
            <a href={props.table.href}>{props.table.label}</a>
          </div>
        ) : (
          <TableEquivalent table={props.table} labelledBy={titleId} />
        )}
      </div>
    </figure>
  );
}

function Absence({ status, reason }: ChartAbsence) {
  return (
    <div className="chart-absence">
      <DataValueState status={status} />
      <div className="chart-absence__reason">{reason}</div>
    </div>
  );
}

function TableEquivalent({ table, labelledBy }: { table: ChartTable; labelledBy: string }) {
  // Only where it is set: a long table sends every attribute of every cell twice.
  const align = (column: number) => (table.columns[column]?.numeric ? { "data-numeric": "" } : null);
  return (
    <Disclosure look="line" className="chart-figure__table" summary={<>Show <span className="sr-only">this chart </span>as a table</>}>
      <Table aria-labelledby={table.caption ? undefined : labelledBy}>
        {table.caption ? <caption className="sr-only">{table.caption}</caption> : null}
        <thead>
          <tr>
            {table.columns.map((column, i) => (
              <th key={i} scope="col" {...align(i)}>{column.label}</th>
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
                  <td key={i} {...align(i)}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </Table>
    </Disclosure>
  );
}
