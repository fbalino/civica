"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";

import { nextSort, sortedOrder, type Sort } from "@/lib/ui/table-order";

import { CountrySearchCombobox } from "../CountrySearchCombobox";
import { Button } from "./Button";
import type { DataTableProps } from "./DataTable";
import { Select } from "./Field";
import { ShowMore } from "./Pagination";
import { TableMarkup, type TableMarkupProps } from "./TableMarkup";

const nameOf = ({ key, values }: TableMarkupProps["lines"][number]) => String(values[0] ?? key);

/** The part of DataTable that runs in the browser: the order of its rows, how many are drawn, and the one a reader looks for. */
export function SortableTable({ initial, onOrder, headings, lines, limit, findCountry = false, ...table }: Omit<TableMarkupProps, "sort" | "inSight" | "onSort" | "bodyRef" | "sortControl"> & { initial: Sort | null; onOrder?: DataTableProps<unknown>["onSort"]; limit?: DataTableProps<unknown>["limit"]; findCountry?: boolean }) {
  const [own, setOwn] = useState(initial);
  const sort = onOrder ? initial : own;
  const [count, setCount] = useState(limit?.rows ?? Infinity);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  /** The country a reader looked for, first in the table whatever the order. */
  const [found, setFound] = useState<string | null>(null);
  const findRef = useRef<HTMLInputElement>(null);
  /** Where each row in the window stood when a heading was pressed, or a country chosen. */
  const before = useRef<Map<string, number> | null>(null);

  const ordered = useMemo(() => {
    const column = headings.findIndex((heading) => heading.id === sort?.by);
    if (!sort || column < 0) return lines;
    return sortedOrder(lines.map((line) => line.values[column]), sort.direction).map((index) => lines[index]);
  }, [headings, lines, sort]);

  const countries = useMemo(() => (findCountry ? lines.map((line) => ({ slug: line.key, name: nameOf(line) })) : []), [findCountry, lines]);
  const places = () => new Map([...(bodyRef.current?.rows ?? [])].map((row) => [row.dataset.row ?? "", row.getBoundingClientRect().top]));
  const change = (next: Sort) => {
    before.current = places();
    (onOrder ?? setOwn)(next);
  };
  const find = (key: string | null) => {
    before.current = places();
    setFound(key);
  };

  // Rows travel to their new place, so a reader can follow the one they watch.
  useLayoutEffect(() => {
    const then = before.current;
    before.current = null;
    if (!then || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const style = getComputedStyle(document.documentElement);
    const timing = { duration: parseFloat(style.getPropertyValue("--duration-slow")), easing: style.getPropertyValue("--ease-in-out") };
    const moves: [HTMLTableRowElement, number][] = [];
    for (const row of bodyRef.current?.rows ?? []) {
      const now = row.getBoundingClientRect().top;
      const was = then.get(row.dataset.row ?? "") ?? now;
      const seen = (top: number) => top > -100 && top < innerHeight + 100;
      if (was !== now && (seen(now) || seen(was))) moves.push([row, Math.max(-innerHeight, Math.min(innerHeight, was - now))]);
    }
    for (const [row, distance] of moves) row.animate([{ translate: `0 ${distance}px` }, { translate: "0 0" }], timing);
  }, [sort, found]);

  const first = ordered.find((line) => line.key === found);
  const arranged = first ? [{ ...first, selected: true }, ...ordered.filter((line) => line !== first)] : ordered;
  const shown = arranged.slice(0, count);
  const sortable = headings.filter((heading) => heading.sortable);
  const drawn = (
    <TableMarkup
      {...table}
      headings={headings}
      lines={limit?.keep ? arranged : shown}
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
  return (
    <>
      {findCountry ? (
        <div className="table-find">
          <CountrySearchCombobox
            fieldRef={findRef}
            countries={countries}
            placeholder="Find a country in the table"
            ariaLabel={`Find a country: ${table.caption}`}
            onSelect={({ slug }) => find(slug)}
          />
          {first ? (
            <Button
              variant="quiet"
              size="sm"
              aria-label={`Clear ${nameOf(first)}`}
              onClick={() => {
                find(null);
                // The button leaves with what it cleared.
                findRef.current?.focus({ preventScroll: true });
              }}
            >
              Clear
            </Button>
          ) : null}
          <span className="sr-only" role="status">{first ? `${nameOf(first)} is the first row of the table.` : ""}</span>
        </div>
      ) : null}
      {drawn}
      {limit ? <ShowMore shown={shown.length} total={lines.length} noun={limit.noun} onMore={() => setCount((rows) => rows * 4)} /> : null}
    </>
  );
}
