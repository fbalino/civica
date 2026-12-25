import type { CSSProperties, ReactNode } from "react";

export interface LegendItem {
  label: ReactNode;
  color?: string;
  /** Mirror the mark: a box for bars and areas, a line for lines. Default box. */
  shape?: "box" | "line" | "dot" | "ring" | "interval" | "hatch";
  /** A count or value printed after the name. */
  value?: ReactNode;
}

/**
 * Names every colour in a chart. Leave it out when there is one series, or
 * when each mark is named beside it.
 */
export function Legend({ items, title }: { items: readonly LegendItem[]; title?: string }) {
  return (
    <div className="chart-legend">
      {title ? <span className="chart-legend__title">{title}</span> : null}
      <ul>
        {items.map(({ label, color, shape = "box", value }, i) => (
          <li key={i}>
            <span
              className="chart-key"
              data-shape={shape}
              style={color ? ({ "--chart-mark": color } as CSSProperties) : undefined}
              aria-hidden="true"
            />
            <span className="chart-legend__name">{label}</span>
            {value === undefined ? null : <span className="chart-legend__value">{value}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
