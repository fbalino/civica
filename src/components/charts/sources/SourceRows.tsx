import type { ComparedPanel } from "@/lib/factbook/reconcile/compared-panel";
import { publisherColor } from "@/lib/charts/palette";
import { lowerFirst } from "@/lib/text/case";
import { PlotDiamond, PlotDot, RowPlot } from "..";
import { families, isForecast, onOneScale, type PlacedRow } from "./records";

/** A bracket past the end of the strips, one piece per row, joining the records of one producer. */
function Bracket({ place }: { place: "first" | "middle" | "last" }) {
  return (
    <svg x="100%" overflow="visible" height="100%" data-wide-only="">
      <line className="source-kin" x1="4" x2="9" y1="50%" y2="50%" />
      <line className="source-kin" x1="9" x2="9" y1={place === "first" ? "50%" : "0"} y2={place === "last" ? "50%" : "100%"} />
    </svg>
  );
}

/**
 * Every record on a line of its own, on one scale. Records of one producer
 * stand together and are joined, so that they never look like separate support.
 */
export function SourceRows({ panel }: { panel: Pick<ComparedPanel, "rows" | "comparison"> }) {
  const scale = onOneScale(panel);
  if (!scale) return null;
  const groups = families(scale.rows);
  const seen = new Set<PlacedRow>();
  const rows = scale.rows.flatMap((row) => {
    if (seen.has(row)) return [];
    const group = groups.find((members) => members.includes(row)) ?? [row];
    group.forEach((member) => seen.add(member));
    return group.map((member, i) => ({ row: member, joined: group.length === 1 ? null : i === 0 ? ("first" as const) : i === group.length - 1 ? ("last" as const) : ("middle" as const) }));
  });
  return (
    <div className="source-rows">
      <RowPlot
        rowHeight={40}
        narrow="stack"
        x={{ scale: scale.x, grid: true }}
        rows={rows.map(({ row, joined }, i) => {
          const shown = row.role === "shown";
          const mark = { x: scale.x(row.number), color: publisherColor(row.publisher), hollow: !shown, at: shown ? 1 : (i / rows.length) * 0.6, r: shown ? 7 : 6 };
          return {
            id: row.id,
            selected: shown,
            label: (
              <>
                {row.publisher}{" "}
                <span className="source-rows__when">
                  {row.when}
                  {joined && row.remark ? (
                    <span className="chart-layer" data-layouts="narrow">
                      , {lowerFirst(row.remark)}
                    </span>
                  ) : null}
                </span>
              </>
            ),
            value: row.display,
            marks: (
              <>
                {isForecast(row) ? <PlotDiamond {...mark} /> : <PlotDot {...mark} />}
                {joined ? <Bracket place={joined} /> : null}
              </>
            ),
          };
        })}
      />
      {groups.length > 0 ? <p className="source-rows__note" data-wide-only="">Joined at the edge: one producer, counted once.</p> : null}
    </div>
  );
}
