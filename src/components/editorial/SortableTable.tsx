"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";

import { nextSort, sortedOrder, type Sort } from "@/lib/ui/table-order";

import type { DataTableProps } from "./DataTable";
import { Select } from "./Field";
import { ShowMore } from "./Pagination";
import { TableMarkup, type TableMarkupProps } from "./TableMarkup";

/** The part of DataTable that runs in the browser: the order of its rows and how many are drawn. */
export function SortableTable({ initial, onOrder, headings, lines, limit, ...table }: Omit<TableMarkupProps, "sort" | "inSight" | "onSort" | "bodyRef" | "sortControl"> & { initial: Sort | null; onOrder?: DataTableProps<unknown>["onSort"]; limit?: DataTableProps<unknown>["limit"] }) {
  const [own, setOwn] = useState(initial);
  const sort = onOrder ? initial : own;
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
    (onOrder ?? setOwn)(next);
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
      lines={limit?.keep ? ordered : shown}
      inSight={limit?.keep ? count : undefined}
      sort={sort}
      onSort={(heading) => change(nextSort(sort, heading.id, heading.numeric))}
      bodyRef={bodyRef}
      sortControl={
        <div className="table-frame__sort">
          <Select
            inline
            label="Order by"
            value={sort ? `${sort.by} ${sort.direction}` : ""}
            options={[
              ...(sort ? [] : [{ value: "", label: "As listed" }]),
              ...sortable.flatMap(({ id, label, numeric }) => [
                { value: `${id} ascending`, label: `${label}, ${numeric ? "lowest first" : "first to last"}` },
                { value: `${id} descending`, label: `${label}, ${numeric ? "highest first" : "last to first"}` },
              ]),
            ]}
            onValueChange={(value) => {
              const [by, direction] = value.split(" ");
              change({ by, direction } as Sort);
            }}
          />
        </div>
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
