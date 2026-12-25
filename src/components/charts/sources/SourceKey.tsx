import type { CSSProperties } from "react";

import type { FactSourcePanelRow } from "@/lib/api/contract/fact-source-panel";
import { CHART_CONTEXT, publisherColor } from "@/lib/charts/palette";

/**
 * The mark a record has in the drawing, for the line that names it: filled is
 * the figure shown, open another measurement, a diamond a forecast, a cross a
 * record that is not used. It always stands beside words that say the same.
 */
export function SourceKey({ publisher, role, forecast = role === "forecast" }: Pick<FactSourcePanelRow, "publisher" | "role"> & { forecast?: boolean }) {
  const color = role === "not_used" ? CHART_CONTEXT : publisherColor(publisher);
  return (
    <svg className="source-key" viewBox="0 0 12 12" style={{ "--chart-mark": color } as CSSProperties} data-shown={role === "shown" ? "" : undefined} aria-hidden="true" focusable="false">
      {role === "not_used" ? <path d="M3 3l6 6M9 3l-6 6" /> : forecast ? <path d="M6 1.2 10.8 6 6 10.8 1.2 6Z" /> : <circle cx="6" cy="6" r="4.4" />}
    </svg>
  );
}
