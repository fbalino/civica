import { ArrowDown, ArrowUp } from "lucide-react";
import type { CSSProperties, ReactNode, Ref } from "react";

import type { Sort, SortValue } from "@/lib/ui/table-order";

import { TableScroll } from "./TableScroll";

export interface TableHeading {
  id: string;
  label: string;
  numeric: boolean;
  meta?: ReactNode;
  priority: 1 | 2 | 3;
  sortable: boolean;
}

export interface TableLine {
  key: string;
  selected: boolean;
  /** By column id. */
  cells: Readonly<Record<string, ReactNode>>;
  values: readonly SortValue[];
}

export interface TableMarkupProps {
  caption: string;
  captionHidden?: boolean;
  compact?: boolean;
  narrow: "scroll" | "stack" | "lines" | "columns";
  headings: readonly TableHeading[];
  lines: readonly TableLine[];
  /** Rows after this many wait for "Show more", but never the selected one. Without scripts they show. */
  inSight?: number;
  sort?: Sort | null;
  onSort?: (heading: TableHeading) => void;
  bodyRef?: Ref<HTMLTableSectionElement>;
  /** Shown above a stacked table, which has no headings to press. */
  sortControl?: ReactNode;
}

const SORT_ICON = { ascending: ArrowUp, descending: ArrowDown };

/**
 * What DataTable draws. Where a phone lays the rows out anew the roles repeat what the elements
 * already mean, because it is then not laid out as a table and some browsers
 * forget that it is one. A cell carries only the attributes it has: a long
 * table drawn on the server sends every one of them twice.
 */
export function TableMarkup({ caption, captionHidden = false, compact = false, narrow, headings, lines, inSight = Infinity, sort, onSort, bodyRef, sortControl }: TableMarkupProps) {
  const role = (name: string) => (narrow === "scroll" ? null : { role: name });
  const cellProps = ({ numeric, priority }: TableHeading) => ({
    ...(numeric ? { className: "num" } : null),
    ...(priority === 1 ? null : { "data-priority": priority }),
  });
  return (
    <div className="table-frame" data-narrow={narrow} style={narrow === "columns" ? ({ "--columns": headings.length - 1 } as CSSProperties) : undefined}>
      {narrow === "stack" || narrow === "lines" ? sortControl : null}
      {headings.some((heading) => heading.priority > 1) ? (
        <label className="table-frame__all">
          <input type="checkbox" /> Show every column
        </label>
      ) : null}
      <TableScroll>
        <table {...role("table")} className={compact ? "data-table data-table--compact" : "data-table"}>
          <caption className={captionHidden ? "sr-only" : undefined}>{caption}</caption>
          <thead {...role("rowgroup")}>
            <tr {...role("row")}>
              {headings.map((heading) => {
                const direction = sort?.by === heading.id ? sort.direction : undefined;
                const Icon = direction ? SORT_ICON[direction] : null;
                return (
                  <th key={heading.id} {...role("columnheader")} scope="col" {...(direction ? { "aria-sort": direction } : null)} {...cellProps(heading)}>
                    {heading.sortable && onSort ? (
                      <button type="button" className="data-table__sort" onClick={() => onSort(heading)}>
                        {heading.label}
                        {Icon ? <Icon aria-hidden /> : null}
                      </button>
                    ) : (
                      heading.label
                    )}
                    {heading.meta ? <span className="data-table__meta">{heading.meta}</span> : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody {...role("rowgroup")} ref={bodyRef}>
            {lines.map((line, at) => (
              <tr key={line.key} data-row={line.key} {...(at < inSight ? null : line.selected ? { "data-apart": "" } : { "data-later": "" })} {...role("row")} {...(line.selected ? { "aria-current": true } : null)}>
                {headings.map((heading, index) =>
                  index === 0 ? (
                    <th key={heading.id} {...role("rowheader")} scope="row" {...cellProps(heading)}>
                      {line.cells[heading.id]}
                    </th>
                  ) : (
                    <td key={heading.id} {...role("cell")} {...(narrow === "stack" ? { "data-label": heading.label } : null)} {...cellProps(heading)}>
                      {line.cells[heading.id]}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </div>
  );
}
