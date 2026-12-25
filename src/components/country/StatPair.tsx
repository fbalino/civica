import type { ReactNode } from "react";

import "./stat-pair.css";

export interface StatPairProps {
  label: ReactNode;
  /** The figure, with its source card when Civica reconciles it. Null prints `absence`, so a missing figure is never dropped in silence. */
  value: ReactNode;
  absence?: string;
  /** The publisher and year, or what the figure counts. */
  note?: ReactNode;
}

/** A label over its figure. Goes inside `StatPairs`. */
export function StatPair({ label, value, absence = "No source", note }: StatPairProps) {
  const missing = value === null || value === undefined || value === "";
  return (
    <div className="stat-pair" data-missing={missing ? "" : undefined}>
      <dt>{label}</dt>
      <dd>{missing ? absence : value}</dd>
      {note ? <dd className="stat-pair__note">{note}</dd> : null}
    </div>
  );
}

/** A few figures in one line, as many as fit. For more than about six, use a table. */
export const StatPairs = ({ children }: { children: ReactNode }) => <dl className="stat-pairs">{children}</dl>;
