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
 * without. `digits` rounds the difference as printed, so 0.3 − 0.1 is 0.2.
 */
export function changesOf(items: readonly ChangeItem[], digits: number, order: "change" | "given" = "change"): { drawn: Changed[]; missing: ChangeItem[] } {
  const factor = 10 ** digits;
  const drawn: Changed[] = [];
  const missing: ChangeItem[] = [];
  for (const item of items) {
    const { from, to } = item;
    if (from === null || to === null) missing.push(item);
    else drawn.push({ ...item, from, to, change: (Math.round(to * factor) - Math.round(from * factor)) / factor || 0 });
  }
  if (order === "change") drawn.sort((a, b) => b.change - a.change || a.label.localeCompare(b.label, "en"));
  return { drawn, missing };
}
