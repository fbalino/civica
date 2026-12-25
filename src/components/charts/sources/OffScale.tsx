import type { ComparedPanel } from "@/lib/factbook/reconcile/compared-panel";
import { capital } from "@/lib/text/case";
import { notOnScale, unusedValue } from "./records";
import { SourceKey } from "./SourceKey";

/**
 * The records a comparison holds and cannot draw, because they count something
 * else or are not used. Each keeps its publisher, year and figure, and says why
 * it is not on the scale.
 */
export function OffScale({ panel }: { panel: Pick<ComparedPanel, "rows" | "comparison"> }) {
  return (
    <div className="source-off">
      <p>Not on this scale</p>
      <ul>
        {notOnScale(panel).map((row) => {
          const value = row.role === "not_used" ? unusedValue(row) : row.display;
          return (
            <li key={row.id}>
              <SourceKey publisher={row.publisher} role={row.role} forecast={row.isProjected} />
              <span>{row.publisher}</span>
              {value === null ? null : <b>{value}{row.role !== "not_used" && row.number !== null && panel.comparison.unit ? ` ${panel.comparison.unit}` : null}</b>}
              <span className="source-off__why">
                {[row.year === null ? null : capital(row.when), row.role === "not_used" ? "Not used" : null, row.remark].filter(Boolean).join(". ")}.
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
