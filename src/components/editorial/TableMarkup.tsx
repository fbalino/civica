import { ArrowDown, ArrowUp } from "lucide-react";
import type { ReactNode, Ref } from "react";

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
  narrow: "scroll" | "stack";
  headings: readonly TableHeading[];
  lines: readonly TableLine[];
  sort?: Sort | null;
  onSort?: (heading: TableHeading) => void;
  bodyRef?: Ref<HTMLTableSectionElement>;
  /** Shown above a stacked table, which has no headings to press. */
  sortControl?: ReactNode;
}

const SORT_ICON = { ascending: ArrowUp, descending: ArrowDown };

/**
 * What DataTable draws. The roles repeat what the elements already mean,
 * because a stacked table is not laid out as one and some browsers then forget
 * that it is a table.
 */
export function TableMarkup({ caption, captionHidden = false, compact = false, narrow, headings, lines, sort, onSort, bodyRef, sortControl }: TableMarkupProps) {
  const cellProps = ({ numeric, priority }: TableHeading) => ({
    className: numeric ? "num" : undefined,
    "data-priority": priority === 1 ? undefined : priority,
  });
  return (
    <div className="table-frame" data-narrow={narrow}>
      {narrow === "stack" ? sortControl : null}
      {headings.some((heading) => heading.priority > 1) ? (
        <label className="table-frame__all">
          <input type="checkbox" /> Show every column
        </label>
      ) : null}
      <TableScroll>
        <table role="table" className={compact ? "data-table data-table--compact" : "data-table"}>
          <caption className={captionHidden ? "sr-only" : undefined}>{caption}</caption>
          <thead role="rowgroup">
            <tr role="row">
              {headings.map((heading) => {
                const direction = sort?.by === heading.id ? sort.direction : undefined;
                const Icon = direction ? SORT_ICON[direction] : null;
                return (
                  <th key={heading.id} role="columnheader" scope="col" aria-sort={direction} {...cellProps(heading)}>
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
          <tbody role="rowgroup" ref={bodyRef}>
            {lines.map((line) => (
              <tr key={line.key} role="row" data-row={line.key} aria-current={line.selected || undefined}>
                {headings.map((heading, index) =>
                  index === 0 ? (
                    <th key={heading.id} role="rowheader" scope="row" {...cellProps(heading)}>
                      {line.cells[heading.id]}
                    </th>
                  ) : (
                    <td key={heading.id} role="cell" data-label={narrow === "stack" ? heading.label : undefined} {...cellProps(heading)}>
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
