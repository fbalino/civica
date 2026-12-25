/** Two dates per thing, and the signed difference between them. */
export interface ChangeItem {
  id: string;
  label: string;
  /** null: no value on that date. The row is then named in the notes and not drawn. */
  from: number | null;
  to: number | null;
  /** Smallest and largest change under other end points, when a release states them. */
  range?: { low: number; high: number };
  /** The one the figure is about. */
  selected?: boolean;
}

export type Changed = ChangeItem & { from: number; to: number; change: number };

/**
 * Splits items into those with both values, largest rise first, and those
 * without. The change is worked out from the values as held, before any
 * rounding for display; `tidy` only clears the residue of binary fractions.
 */
export function changesOf(items: readonly ChangeItem[], order: "change" | "given" = "change"): { drawn: Changed[]; missing: ChangeItem[] } {
  const drawn: Changed[] = [];
  const missing: ChangeItem[] = [];
  for (const item of items) {
    const { from, to } = item;
    if (from === null || to === null) missing.push(item);
    else drawn.push({ ...item, from, to, change: tidy(to - from) });
  }
  if (order === "change") drawn.sort((a, b) => b.change - a.change || (a.label < b.label ? -1 : 1));
  return { drawn, missing };
}

const tidy = (difference: number) => Number(difference.toFixed(10)) || 0;

/** "−0.45" as −0.45. */
const read = (printed: string) => Number(printed.replace(/,/g, "").replace("−", "-"));

/** Whether a reader who subtracts the two printed values gets another number than the printed change. */
export function printsApart({ from, to, change }: Changed, print: (value: number) => string): boolean {
  return Math.abs(read(print(to)) - read(print(from)) - read(print(change))) > 1e-9;
}
