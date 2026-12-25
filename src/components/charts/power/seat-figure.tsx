import type { ReactNode } from "react";

import { Legend, type ChartMark, type ChartTable, type LegendItem } from "@/components/charts";
import { CHART_CONTEXT, formatChartValue, LAYOUTS, type Layout } from "@/lib/charts";
import { chamberColors, readChamber, seatShare, type Bloc, type Chamber, type ChamberReading } from "./chamber";

const OPEN = "var(--chart-axis)";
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
  /** Undefined for a seat no party holds: it is drawn open. */
  colorOf(bloc: Pick<Bloc, "id" | "kind">): string | undefined;
  marks: ChartMark[];
  table: ChartTable;
  /** Why a chamber shows no parties, to stand under the drawing. */
  problems: ReactNode;
}

/** Everything a seat figure says besides its drawing, from one reading of the data. */
export function seatFigure(chambers: readonly Chamber[]): SeatFigure {
  const readings = chambers.map(readChamber);
  const colors = chamberColors(chambers);
  const colorOf: SeatFigure["colorOf"] = ({ id, kind }) =>
    kind === "unattributed" ? undefined : kind === "remainder" ? CHART_CONTEXT : colors(id);

  const all = readings.map((reading) => ({ reading, seats: new Map(drawnBlocs(reading).map((bloc) => [bloc.id, bloc])) }));
  const blocs = [...new Map(all.flatMap(({ seats }) => [...seats]).map(([id, bloc]) => [id, bloc])).values()];
  const last = (bloc: Bloc) => Number(bloc.kind !== "party") + Number(bloc.kind === "unattributed");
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

/**
 * The blocs with their seats, less the ones whose whole name the drawing
 * already prints in a layout. Parties that share the context colour are
 * counted together.
 */
export function SeatLegend({ reading, colorOf, printed }: { reading: ChamberReading; colorOf: SeatFigure["colorOf"]; printed(id: string): readonly Layout[] }) {
  const blocs = drawnBlocs(reading);
  const parties = blocs.filter(({ kind }) => kind === "party");
  const small = parties.filter((bloc) => colorOf(bloc) === CHART_CONTEXT);
  const item = (bloc: Pick<Bloc, "id" | "name" | "kind" | "seats">): LegendItem => {
    const color = colorOf(bloc);
    return { label: bloc.name, color: color ?? OPEN, shape: color ? "box" : "ring", value: formatChartValue(bloc.seats), layouts: LAYOUTS.filter((layout) => !printed(bloc.id).includes(layout)) };
  };
  const together = { ...small[0], id: "smaller-parties", name: `${small.length} smaller parties`, seats: small.reduce((sum, { seats }) => sum + seats, 0) };
  return (
    <Legend
      items={[
        ...parties.filter((bloc) => !small.includes(bloc)),
        ...(small.length > 1 ? [together] : small),
        ...blocs.filter(({ kind }) => kind !== "party"),
      ].map(item)}
    />
  );
}
