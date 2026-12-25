import type { ComponentProps, ReactNode } from "react";

import { DataValueState } from "@/components/DataValueState";
import type { DataValueStatus } from "@/lib/data/value-state";
import type { Sort, SortValue } from "@/lib/ui/table-order";

import { SortableTable } from "./SortableTable";
import { TableMarkup, type TableHeading, type TableLine } from "./TableMarkup";
import { TableScroll } from "./TableScroll";

export interface Column<Row> {
  id: string;
  label: string;
  /** What this column holds for a row. Nothing (`null`) is shown as `absent`. */
  cell: (row: Row) => ReactNode;
  /** The value to order rows by. Gives the heading a button. */
  sortValue?: (row: Row) => SortValue;
  numeric?: boolean;
  /** Under the label: the unit, the source. */
  meta?: ReactNode;
  /**
   * What happens where there is no room for every column: 1 always stays, 3
   * goes first, then 2. "Every column" above the table brings them back.
   */
  priority?: 1 | 2 | 3;
  /** Which kind of absence an empty cell is, where that is known. Otherwise it says only "Not on record". */
  absent?: Exclude<DataValueStatus, "observed" | "disputed">;
}

export interface DataTableProps<Row> {
  /** Says what the rows are. The table's name for everyone. */
  caption: string;
  /** Read it out, but do not print it: a heading above already says it. */
  captionHidden?: boolean;
  /** The first column names the row, and stays in view while the others scroll. */
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  sort?: Sort;
  /** The page keeps the order, because something else on it follows: pass the new one back as `sort`. */
  onSort?: (next: Sort) => void;
  /**
   * On a phone: `scroll` keeps the columns, for figures read down a column.
   * `stack` turns each row into a short list, for words read row by row.
   * `lines` does the same without the headings, for cells that say by
   * themselves what they are: the first two share a line.
   * `columns` keeps two or three things side by side, with the name of the row
   * above them. On a wide page its columns are equal and start where a figure
   * does, so tables and figures of one comparison line up.
   */
  narrow?: "scroll" | "stack" | "lines" | "columns";
  compact?: boolean;
  /** The row the page is about. */
  selected?: string;
  /**
   * How many rows to start with, and what they are called, for "Show more".
   * With `keep` the rest is in the page from the start and only out of sight,
   * so it is all there without scripts. For up to a few hundred rows.
   */
  limit?: { rows: number; noun: string; keep?: boolean };
  /**
   * For a long table of countries: a search above it brings one to its first
   * row. `rowKey` is then the last part of the country's address, and the first
   * column sorts by its name.
   */
  findCountry?: boolean;
}

/**
 * Rows of the same kind of thing, one value to a cell. The cells are drawn
 * where the table is written, on the server if it is there; only their
 * order and their number are handed to the browser.
 */
export function DataTable<Row>({ columns, rows, rowKey, sort, onSort, selected, narrow = "scroll", limit, findCountry, ...look }: DataTableProps<Row>) {
  const headings: TableHeading[] = columns.map(({ id, label, numeric = false, meta, priority = 1, sortValue }) => ({
    id,
    label,
    numeric,
    meta,
    priority,
    sortable: sortValue !== undefined,
  }));
  const lines: TableLine[] = rows.map((row) => {
    const key = rowKey(row);
    return {
      key,
      selected: key === selected,
      cells: Object.fromEntries(
        columns.map(({ id, cell, absent }) => {
          const content = cell(row);
          const empty = content === null || content === undefined || content === "" || content === false;
          return [id, empty ? <DataValueState status={absent ?? "missing"} label={absent ? undefined : "Not on record"} /> : content];
        }),
      ),
      values: columns.map(({ sortValue }) => sortValue?.(row) ?? null),
    };
  });
  const table = { ...look, headings, lines, narrow };
  return headings.some((heading) => heading.sortable) || limit || findCountry ? <SortableTable {...table} initial={sort ?? null} onOrder={onSort} limit={limit} findCountry={findCountry} /> : <TableMarkup {...table} />;
}

/**
 * The same look for a table written out by hand: merged headings, a row of
 * totals, Markdown. Prefer DataTable, which also knows what to do on a phone.
 */
export function Table({ className, compact = false, ...props }: ComponentProps<"table"> & { compact?: boolean }) {
  return (
    <TableScroll>
      <table className={["data-table", compact && "data-table--compact", className].filter(Boolean).join(" ")} {...props} />
    </TableScroll>
  );
}
