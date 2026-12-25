import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { round2 } from "@/lib/charts/measure";
import { publisherColor } from "@/lib/charts/palette";
import { ChartArrival } from "../arrival";
import { Plot, PlotDiamond, PlotDot, PlotLabel } from "..";
import { families, isForecast, onOneScale, type PlacedRow } from "./records";

/** The narrowest the lanes are ever drawn, in pixels, and what marks need there to stay apart. */
const WIDTH = 220;
const APART = (14 / WIDTH) * 100;
const STEP = 13;
const LANE = 26;
const TOP = 30;

interface Placed {
  row: PlacedRow;
  x: number;
  lane: 0 | 1;
  /** How many steps below its lane it stands, clear of the marks before it. */
  down: number;
}

/**
 * Measurements printed for the year shown have the first lane; other years and
 * forecasts the one below, so a difference of date never looks like one of
 * opinion. A line joins the records of one producer and runs along the top of
 * a lane, so a mark it does not join steps down off it.
 */
function place(rows: readonly PlacedRow[], x: (value: number) => number): Placed[] {
  const shown = rows.find((row) => row.role === "shown")!;
  const kin = new Set(families(rows).flat());
  const laneOf = (row: PlacedRow): 0 | 1 => (row === shown || (!isForecast(row) && row.year === shown.year) ? 0 : 1);
  const order = [...rows].sort(
    (a, b) => laneOf(a) - laneOf(b) || Number(kin.has(b)) - Number(kin.has(a)) || Number(b === shown) - Number(a === shown) || a.number - b.number,
  );
  const placed: Placed[] = [];
  for (const row of order) {
    const lane = laneOf(row);
    const at = x(row.number);
    const joined = order.filter((other) => kin.has(other) && laneOf(other) === lane).map((other) => x(other.number));
    const underLine = !kin.has(row) && joined.length > 1 && at > Math.min(...joined) - APART && at < Math.max(...joined) + APART;
    let down = underLine ? 1 : 0;
    while (placed.some((other) => other.lane === lane && other.down === down && Math.abs(other.x - at) < APART)) down += 1;
    placed.push({ row, x: at, lane, down });
  }
  return placed;
}

/** The scale inside a source card: every comparable record on it, and the shown one named. */
export function SourceLanes({ panel }: { panel: Pick<FactSourcePanel, "rows" | "comparison"> }) {
  const scale = onOneScale(panel);
  if (!scale) return null;
  const marks = place(scale.rows, scale.x);
  const pct = (value: number) => `${round2(value)}%`;
  const deepest = (lane: number) => Math.max(0, ...marks.filter((mark) => mark.lane === lane).map((mark) => mark.down));
  const lanes = marks.some((mark) => mark.lane === 1) ? 2 : 1;
  const starts = [TOP, TOP + deepest(0) * STEP + LANE];
  const height = starts[lanes - 1] + deepest(lanes - 1) * STEP + STEP;
  const y = ({ lane, down }: Pick<Placed, "lane" | "down">) => ((starts[lane] + down * STEP) / height) * 100;
  const between = ((starts[1] - LANE / 2) / height) * 100;
  const shown = marks.find((mark) => mark.row.role === "shown")!;
  const names = [shown.row.year === null ? "Shown" : String(shown.row.year), "Other"].slice(0, lanes);
  const joined = families(scale.rows).flatMap((group) => {
    const path = group.map((row) => marks.find((mark) => mark.row === row)!).sort((a, b) => a.x - b.x);
    return path.slice(1).map((to, i) => ({ from: path[i], to }));
  });
  // The figure shown lands last, over the others.
  const drawn = [...marks].sort((a, b) => Number(a === shown) - Number(b === shown) || a.x - b.x);

  return (
    <ChartArrival className="source-lanes" onLoad>
      <Plot
        height={height}
        x={{ scale: scale.x }}
        y={{ grid: false, scale: { ticks: names.map((label, lane) => ({ at: y({ lane: lane as 0 | 1, down: 0 }), label })) } }}
        labels={
          <PlotLabel x={shown.x} y={y(shown)} dy={-17} dx={shown.x < 10 ? -6 : shown.x > 90 ? 6 : 0} align={shown.x < 10 ? "start" : shown.x > 90 ? "end" : "center"}>
            <b>Shown</b>
          </PlotLabel>
        }
      >
        <line className="source-lanes__rule" x1="0" x2="100%" y1="100%" y2="100%" />
        {lanes === 2 ? <line className="source-lanes__rule" x1="0" x2="100%" y1={pct(between)} y2={pct(between)} /> : null}
        {scale.x.ticks.map((tick) => (
          <svg key={tick.at} x={`${tick.at}%`} y="100%" overflow="visible">
            <line className="source-lanes__tick" y1="-3" y2="3" />
          </svg>
        ))}
        {joined.map(({ from, to }) => <line key={to.row.id} className="source-kin" x1={pct(from.x)} y1={pct(y(from))} x2={pct(to.x)} y2={pct(y(to))} />)}
        {drawn.map((mark, i) => {
          const props = { x: mark.x, y: y(mark), color: publisherColor(mark.row.publisher), hollow: mark !== shown, at: mark === shown ? 1 : (i / drawn.length) * 0.6 };
          return isForecast(mark.row) ? <PlotDiamond key={mark.row.id} {...props} r={5.5} /> : <PlotDot key={mark.row.id} {...props} r={mark === shown ? 6 : 5} />;
        })}
      </Plot>
    </ChartArrival>
  );
}
