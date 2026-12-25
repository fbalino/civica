"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";

import { nextSort, sortedOrder, type Sort } from "@/lib/ui/table-order";

import type { DataTableProps } from "./DataTable";
import { ShowMore } from "./Pagination";
import { TableMarkup, type TableMarkupProps } from "./TableMarkup";

/** The part of DataTable that runs in the browser: the order of its rows and how many are drawn. */
export function SortableTable({ initial, headings, lines, limit, ...table }: Omit<TableMarkupProps, "sort" | "onSort" | "bodyRef" | "sortControl"> & { initial: Sort | null; limit?: DataTableProps<unknown>["limit"] }) {
  const [sort, setSort] = useState(initial);
  const [count, setCount] = useState(limit?.rows ?? Infinity);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  /** Where each row in the window stood when a heading was pressed. */
  const before = useRef<Map<string, number> | null>(null);

  const ordered = useMemo(() => {
    const column = headings.findIndex((heading) => heading.id === sort?.by);
    if (!sort || column < 0) return lines;
    return sortedOrder(lines.map((line) => line.values[column]), sort.direction).map((index) => lines[index]);
  }, [headings, lines, sort]);

  const change = (next: Sort) => {
    before.current = new Map([...(bodyRef.current?.rows ?? [])].map((row) => [row.dataset.row ?? "", row.getBoundingClientRect().top]));
    setSort(next);
  };

  // Rows travel to their new place, so a reader can follow the one they watch.
  useLayoutEffect(() => {
    const places = before.current;
    before.current = null;
    if (!places || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const style = getComputedStyle(document.documentElement);
    const timing = { duration: parseFloat(style.getPropertyValue("--duration-slow")), easing: style.getPropertyValue("--ease-in-out") };
    const moves: [HTMLTableRowElement, number][] = [];
    for (const row of bodyRef.current?.rows ?? []) {
      const now = row.getBoundingClientRect().top;
      const then = places.get(row.dataset.row ?? "") ?? now;
      const seen = (top: number) => top > -100 && top < innerHeight + 100;
      if (then !== now && (seen(now) || seen(then))) moves.push([row, Math.max(-innerHeight, Math.min(innerHeight, then - now))]);
    }
    for (const [row, distance] of moves) row.animate([{ translate: `0 ${distance}px` }, { translate: "0 0" }], timing);
  }, [sort]);

  const shown = ordered.slice(0, count);
  const sortable = headings.filter((heading) => heading.sortable);
  const drawn = (
    <TableMarkup
      {...table}
      headings={headings}
      lines={shown}
      sort={sort}
      onSort={(heading) => change(nextSort(sort, heading.id, heading.numeric))}
      bodyRef={bodyRef}
      sortControl={
        <label className="table-frame__sort">
          Order by
          <select
            value={sort ? `${sort.by} ${sort.direction}` : ""}
            onChange={(event) => {
              const [by, direction] = event.target.value.split(" ");
              change({ by, direction } as Sort);
            }}
          >
            {sort ? null : <option value="">As listed</option>}
            {sortable.flatMap((heading) => [
              <option key={`${heading.id}-up`} value={`${heading.id} ascending`}>
                {heading.label}, {heading.numeric ? "lowest first" : "first to last"}
              </option>,
              <option key={`${heading.id}-down`} value={`${heading.id} descending`}>
                {heading.label}, {heading.numeric ? "highest first" : "last to first"}
              </option>,
            ])}
          </select>
        </label>
      }
    />
  );
  if (!limit) return drawn;
  return (
    <>
      {drawn}
      <ShowMore shown={shown.length} total={lines.length} noun={limit.noun} onMore={() => setCount((rows) => rows * 4)} />
    </>
  );
}
