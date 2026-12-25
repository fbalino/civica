/** The order of a sorted table. Kept apart from React so it can be tested alone. */
import { comparePublicLabels } from "@/lib/i18n/presentation";

export type SortValue = number | string | null | undefined;
export type SortDirection = "ascending" | "descending";
export interface Sort {
  /** The column's id. */
  by: string;
  direction: SortDirection;
}

/** Row positions in the asked order. A row with no value comes last either way; ties keep their order. */
export function sortedOrder(values: readonly SortValue[], direction: SortDirection): number[] {
  const sign = direction === "ascending" ? 1 : -1;
  return values
    .map((_, index) => index)
    .sort((a, b) => {
      const [first, second] = [values[a], values[b]];
      if (first == null || second == null) return first == null ? (second == null ? 0 : 1) : -1;
      if (typeof first === "number" && typeof second === "number") return (first - second) * sign;
      return comparePublicLabels(String(first), String(second)) * sign;
    });
}

/** What pressing a heading does: turn the order round, or start with the largest number or the letter A. */
export function nextSort(current: Sort | null, by: string, numeric: boolean): Sort {
  if (current?.by === by) return { by, direction: current.direction === "ascending" ? "descending" : "ascending" };
  return { by, direction: numeric ? "descending" : "ascending" };
}
