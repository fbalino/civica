import type { CSSProperties, ReactNode } from "react";

import { Legend, type ChartMark, type ChartTable, type LegendItem } from "@/components/charts";
import { CHART_CONTEXT, CHART_NEUTRAL, formatChartValue, LAYOUTS, needsEdge, type Layout } from "@/lib/charts";
import { chamberColors, isFilled, readChamber, seatShare, smallParties, type Bloc, type Chamber, type ChamberReading } from "./chamber";

const OPEN = "var(--rule-mid)";
/** Stands for every seat of a chamber whose parties cannot be shown. */
export const NOT_SHOWN: Pick<Bloc, "id" | "name" | "kind"> = { id: "no-party-shown", name: "Parties not shown", kind: "unattributed" };

export interface DrawnBloc extends Bloc {
  /** Seats before this bloc, in drawing order. */
  from: number;
}

/** The blocs to draw, with one open block when the parties cannot be shown. */
export function drawnBlocs({ blocs, problem, total }: ChamberReading): DrawnBloc[] {
  let from = 0;
  return (problem ? [{ ...NOT_SHOWN, seats: total }] : blocs).map((bloc) => {
    const drawn = { ...bloc, from };
    from += bloc.seats;
    return drawn;
  });
}

export interface SeatFigure {
  readings: ChamberReading[];
  /**
   * Undefined for a seat nobody holds or no party is reported for: it is drawn
   * open. In a chamber, the parties its list counts together share the neutral.
   */
  colorOf(bloc: Pick<Bloc, "id" | "kind">, reading?: ChamberReading): string | undefined;
  marks: ChartMark[];
  table: ChartTable;
  /** Why a chamber shows no parties, to stand under the drawing. */
  problems: ReactNode;
}

/** Everything a seat figure says besides its drawing, from one reading of the data. */
export function seatFigure(chambers: readonly Chamber[]): SeatFigure {
  const readings = chambers.map(readChamber);
  const colors = chamberColors(chambers);
  const small = new Map(readings.map((reading) => [reading.id, smallParties(reading)]));
  const colorOf: SeatFigure["colorOf"] = (bloc, reading) =>
    !isFilled(bloc) ? undefined : bloc.kind === "remainder" ? CHART_CONTEXT : reading && small.get(reading.id)?.has(bloc.id) ? CHART_NEUTRAL : colors(bloc.id);

  const all = readings.map((reading) => ({ reading, seats: new Map(drawnBlocs(reading).map((bloc) => [bloc.id, bloc])) }));
  const blocs = [...new Map(all.flatMap(({ seats }) => [...seats]).map(([id, bloc]) => [id, bloc])).values()];
  const last = (bloc: Bloc) => Number(bloc.kind !== "party") + Number(!isFilled(bloc));
  blocs.sort((a, b) => last(a) - last(b));

  const single = readings.length === 1;
  const problems = readings.filter(({ problem }) => problem);
  return {
    readings,
    colorOf,
    marks: blocs.map((bloc) => ({
      id: bloc.id,
      title: bloc.name,
      rows: all.flatMap(({ reading, seats }) => {
        const held = seats.get(bloc.id)?.seats;
        if (held === undefined) return [];
        // All the seats of a chamber without parties: a share of them would say nothing.
        if (bloc.id === NOT_SHOWN.id) return [{ label: single ? "Seats" : reading.name, value: formatChartValue(held) }];
        const count = `${formatChartValue(held)} of ${formatChartValue(reading.total)}`;
        const share = seatShare(held, reading.total);
        return single
          ? [{ label: "Seats", value: count }, { label: "Share", value: share }]
          : [{ label: reading.name, value: `${count}, ${share}` }];
      }),
      note: bloc.id === NOT_SHOWN.id ? undefined : "Shares are a Civica calculation.",
    })),
    problems: problems.length > 0 ? problems.map(({ id, name, problem }) => <p key={id} className="seat-problem">{single ? null : `${name}. `}{problem}</p>) : undefined,
    table: {
      columns: [
        { label: "Party" },
        ...readings.flatMap(({ name }) => [
          { label: single ? "Seats" : `${name}, seats`, numeric: true },
          { label: single ? "Share (Civica calculation)" : `${name}, share (Civica calculation)`, numeric: true },
        ]),
      ],
      rows: blocs.map((bloc) => ({
        id: bloc.id,
        cells: [
          bloc.name,
          ...all.flatMap(({ reading, seats }) => {
            const held = seats.get(bloc.id)?.seats;
            return held === undefined ? ["not listed", "not listed"] : [formatChartValue(held), bloc.id === NOT_SHOWN.id ? "" : seatShare(held, reading.total)];
          }),
        ],
      })),
    },
  };
}

/** The smallest parties are counted together; the table names them all. */
function listed(reading: ChamberReading): Pick<Bloc, "id" | "name" | "short" | "kind" | "seats">[] {
  const blocs = drawnBlocs(reading);
  const small = smallParties(reading);
  const apart = blocs.filter(({ id }) => !small.has(id));
  if (small.size === 0) return apart;
  const together = { id: SMALLER_ID, name: `${small.size} smaller parties`, short: undefined, kind: "party" as const, seats: blocs.reduce((sum, { id, seats }) => sum + (small.has(id) ? seats : 0), 0) };
  return [...apart.filter(({ kind }) => kind === "party"), together, ...apart.filter(({ kind }) => kind !== "party")];
}

const SMALLER_ID = "smaller-parties";
const markOf = (bloc: Pick<Bloc, "id" | "kind">, reading: ChamberReading, colorOf: SeatFigure["colorOf"]) => (bloc.id === SMALLER_ID ? CHART_NEUTRAL : colorOf(bloc, reading));

/**
 * Every party of a chamber on a line of its own: its mark, its seats, and its share. The key and the figures in one.
 * With `top` a phone counts the ones after it on one line.
 */
export function SeatList({ reading, colorOf, top = Infinity }: { reading: ChamberReading; colorOf: SeatFigure["colorOf"]; top?: number }) {
  // A chamber without parties has said so already, under its drawing.
  if (reading.problem) return null;
  const lines = listed(reading);
  const later = lines.length > top + 1 ? lines.slice(top) : [];
  return (
    <ul className="seat-list">
      {lines.map((bloc) => {
        const color = markOf(bloc, reading, colorOf);
        return (
          <li key={bloc.id} data-mark={bloc.id} data-later={later.includes(bloc) ? "" : undefined}>
            <span className="chart-key" data-shape={color ? "dot" : "ring"} data-edge={needsEdge(color) ? "" : undefined} style={{ "--chart-mark": color ?? OPEN } as CSSProperties} aria-hidden="true" />
            <span>{bloc.name}{bloc.short && !bloc.name.includes(bloc.short) ? <span className="seat-list__short"> {bloc.short}</span> : null}</span>
            <b>{formatChartValue(bloc.seats)}</b>
            <span>{seatShare(bloc.seats, reading.total)}</span>
          </li>
        );
      })}
      {later.length > 0 ? (
        <li className="seat-list__rest">
          <span className="chart-key" data-shape="ring" style={{ "--chart-mark": OPEN } as CSSProperties} />
          <span>{later.length} more, in the table</span>
          <b>{formatChartValue(later.reduce((sum, { seats }) => sum + seats, 0))}</b>
          <span />
        </li>
      ) : null}
    </ul>
  );
}

/**
 * The blocs with their seats, less the ones whose whole name the drawing
 * already prints in a layout.
 */
export function SeatLegend({ reading, colorOf, printed }: { reading: ChamberReading; colorOf: SeatFigure["colorOf"]; printed(id: string): readonly Layout[] }) {
  const item = (bloc: Pick<Bloc, "id" | "name" | "kind" | "seats">): LegendItem => {
    const color = markOf(bloc, reading, colorOf);
    return { label: bloc.name, color: color ?? OPEN, shape: color ? "box" : "ring", value: formatChartValue(bloc.seats), layouts: LAYOUTS.filter((layout) => !printed(bloc.id).includes(layout)) };
  };
  return <Legend items={listed(reading).map(item)} />;
}
