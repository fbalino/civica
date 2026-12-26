import type { ChangeItem } from "@/components/charts/time/differences";
import { joinWords } from "@/lib/charts/words";
import type { GovernanceChangeResult, GovernanceChangeRow, GovernanceChangeView } from "./explorer";

/** How many countries stand at each end, and in a view of one direction. */
const ENDS = 8;
const ONE_WAY = 20;

export interface ChangeStory {
  /** The finding, in the publisher's own direction. */
  title: string;
  items: ChangeItem[];
  /** Comparable countries that are only in the table. */
  left: number;
}

/**
 * A row for the chart. The archive states the range of a change in the
 * publisher's favourable direction; the chart draws the plain difference, so a
 * series whose low number is the favourable one is turned back.
 */
export function changeItem(row: GovernanceChangeRow, isInverted: boolean): ChangeItem {
  const [low, high] = isInverted ? [-row.sensitivityMax, -row.sensitivityMin] : [row.sensitivityMin, row.sensitivityMax];
  return { id: row.jurisdictionSlug, label: row.jurisdictionName, from: row.startValue, to: row.endValue, range: { low, high } };
}

/** The countries that moved most, and the sentence that says so. Null when the movers may not be ordered. */
export function changeStory(result: GovernanceChangeResult, view: GovernanceChangeView, isInverted: boolean): ChangeStory | null {
  if (result.status !== "ranked") return null;
  const ups = result.rows.filter(({ rawDelta }) => rawDelta > 0).sort((a, b) => b.rawDelta - a.rawDelta);
  const downs = result.rows.filter(({ rawDelta }) => rawDelta < 0).sort((a, b) => a.rawDelta - b.rawDelta);
  const first = (rows: readonly GovernanceChangeRow[]) => {
    const tied = rows.filter(({ rawDelta }) => rawDelta === rows[0].rawDelta);
    return tied.length > 3 ? `${tied[0].jurisdictionName} and ${tied.length - 1} others` : joinWords(tied.map(({ jurisdictionName }) => jurisdictionName));
  };
  const rows = view === "increases" ? ups.slice(0, ONE_WAY) : view === "decreases" ? downs.slice(0, ONE_WAY) : [...ups.slice(0, ENDS), ...downs.slice(0, ENDS).reverse()];
  const counted = view === "increases" ? ups.length : view === "decreases" ? downs.length : result.rows.length;
  const parts = [
    ...(view !== "decreases" && ups.length > 0 ? [`${first(ups)} rose most`] : []),
    ...(view !== "increases" && downs.length > 0 ? [`${first(downs)} fell furthest`] : []),
  ];
  const nothing = view === "increases" ? "No country rose" : view === "decreases" ? "No country fell" : "No country’s figure changed";
  return {
    title: parts.length > 0 ? parts.join("; ") : nothing,
    items: rows.map((row) => changeItem(row, isInverted)),
    left: counted - rows.length,
  };
}

/** The median size of a change, rise or fall alike. */
export function middleMove(rows: readonly GovernanceChangeRow[]): number | null {
  if (rows.length === 0) return null;
  const moves = rows.map(({ rawDelta }) => Math.abs(rawDelta)).sort((a, b) => a - b);
  const half = Math.floor(moves.length / 2);
  return moves.length % 2 === 1 ? moves[half] : (moves[half - 1] + moves[half]) / 2;
}
