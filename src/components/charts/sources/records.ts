import type { ComparedPanel, ComparedRow } from "@/lib/factbook/reconcile/compared-panel";
import { round2 } from "@/lib/charts/measure";
import { FROM_ANOTHER_PRODUCER } from "@/lib/factbook/reconcile/reader-language";
import { linearScale, type LinearScale } from "@/lib/charts/scales";

/** Room at each end of a scale for half a mark, in plot units. */
const INSET = 3;

export type PlacedRow = ComparedRow & { number: number };

export const isCompiled = (row: Pick<ComparedRow, "independentEligible">) => !row.independentEligible;
export const isForecast = (row: Pick<ComparedRow, "role" | "isProjected">) => row.role === "forecast" || (row.role === "shown" && row.isProjected);

/**
 * The records that can stand on one scale, and that scale. Null when the
 * figures round to the same number, are words, or count different things.
 */
export function onOneScale({ rows, comparison }: Pick<ComparedPanel, "rows" | "comparison">): { rows: PlacedRow[]; x: LinearScale } | null {
  const shown = rows.find((row) => row.role === "shown");
  if (!comparison.ticks || !shown) return null;
  const placed = rows.filter((row): row is PlacedRow => row.role !== "not_used" && row.number !== null && row.basis === shown.basis);
  const values = placed.map((row) => row.number);
  const ticks = comparison.ticks;
  const scale = linearScale({ domain: [Math.min(...values), Math.max(...values)], ticks: ticks.map((tick) => tick.value) });
  // The lowest and the highest figure stand on the ends, so the ends keep room for their marks.
  const inset = (at: number) => round2(INSET + (at * (100 - 2 * INSET)) / 100);
  return {
    rows: placed,
    x: Object.assign((value: number) => inset(scale(value)), {
      domain: scale.domain,
      // The model words the ticks, because only it knows the fact's unit.
      ticks: scale.ticks.map((tick, i) => ({ at: inset(tick.at), label: ticks[i].label })),
    }),
  };
}

/** The records a drawing leaves out. None when nothing is drawn, because then the table is the figure. */
export function notOnScale(panel: Pick<ComparedPanel, "rows" | "comparison">): ComparedRow[] {
  const placed = onOneScale(panel)?.rows;
  return placed ? panel.rows.filter(({ id }) => !placed.some((row) => row.id === id)) : [];
}

/**
 * What a record that is not used printed. A figure that failed the check on its
 * range is not repeated: it may be a misreading, and the publisher would seem
 * to have printed it.
 */
export function unusedValue(row: Pick<ComparedRow, "isRejected" | "valueStatus" | "display">): string | null {
  return row.isRejected || (row.valueStatus !== "observed" && row.valueStatus !== "disputed") ? null : row.display;
}

/** Records of one producer, when it has more than one here. Forecasts, compilations, and a figure said to be another producer's stand alone. */
export function families(rows: readonly PlacedRow[]): PlacedRow[][] {
  const groups = new Map<string, PlacedRow[]>();
  for (const row of rows) {
    if (isCompiled(row) || isForecast(row) || row.remark?.includes(FROM_ANOTHER_PRODUCER)) continue;
    groups.set(row.producingFamily, [...(groups.get(row.producingFamily) ?? []), row]);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}
