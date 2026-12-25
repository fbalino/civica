import type { RefObject } from "react";

import { ChartKey } from "./Legend";

export interface ChartMarkRow {
  label: string;
  /** Already formatted. Browsers and the server can format differently. */
  value: string;
  /** Shows the series key beside the row. */
  color?: string;
}

/** One thing a reader can point at. Matches drawings by their `mark` id. */
export interface ChartMark {
  id: string;
  title: string;
  rows?: readonly ChartMarkRow[];
  note?: string;
}

/** What a mark says in one breath. */
export function spokenText({ title, rows = [], note }: Omit<ChartMark, "id">): string {
  return [title, ...rows.map((row) => `${row.label}: ${row.value}`), note].filter(Boolean).join(". ");
}

/** Names and values, as in the bubble and beside a map. */
export function ReadoutRows({ rows }: { rows: readonly ChartMarkRow[] }) {
  return (
    <dl>
      {rows.map(({ label, value, color }, i) => (
        <div key={i}>
          <dt>
            {color ? <ChartKey shape="line" color={color} /> : null}
            {label}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The mark being read, in sight. Its owner places it and says it to screen readers. */
export function ReadoutBubble({ ref, title, rows, note }: Omit<ChartMark, "id"> & { ref: RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={ref} className="chart-readout" aria-hidden="true">
      <div className="chart-readout__title">{title}</div>
      {/* The ground is dark in both themes, so the keys take the colors that were chosen for a dark one. */}
      {rows?.length ? <div data-theme="dark"><ReadoutRows rows={rows} /></div> : null}
      {note ? <div className="chart-readout__note">{note}</div> : null}
    </div>
  );
}

/** Puts a bubble at its corner. On a narrow chart it takes the whole width, so set that before measuring. */
export function moveBubble(bubble: HTMLElement, narrow: boolean, place: (size: { width: number; height: number }) => { left: number; top: number }) {
  bubble.toggleAttribute("data-narrow", narrow);
  const { left, top } = place({ width: bubble.offsetWidth, height: bubble.offsetHeight });
  bubble.style.transform = `translate(${left}px, ${top}px)`;
}
