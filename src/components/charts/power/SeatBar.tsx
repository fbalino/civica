import { ChartFigure, Plot, PlotBar, PlotLabel, type FigureText } from "@/components/charts";
import { estimateTextWidth, formatChartValue, LAYOUT_WIDTH, LAYOUTS, linearScale } from "@/lib/charts";
import { majorityLabel, type Chamber } from "./chamber";
import { drawnBlocs, seatFigure, SeatLegend } from "./seat-figure";

export interface SeatBarProps extends FigureText {
  chamber: Chamber;
  /**
   * Words over the majority line, where "180 held, 289 needed" would not say
   * who holds them: the line often stands over another party's seats.
   */
  majority?: string;
}

const HEIGHT = 40;

/** A whole chamber as one bar, for lists of contests and other tight places. The full width is every seat. */
export function SeatBar({ chamber, majority, ...text }: SeatBarProps) {
  const { readings: [reading], colorOf, marks, table, problems } = seatFigure([chamber]);
  const { total, needed } = reading;
  const x = linearScale({ domain: [0, total], ticks: [total], format: { unit: total === 1 ? "seat" : "seats" } });
  // Right after the last seat needed, as in the chamber drawn seat by seat.
  const line = x(needed);
  const segments = drawnBlocs(reading).map((bloc) => {
    const [from, to] = [x(bloc.from), x(bloc.from + bloc.seats)];
    const count = formatChartValue(bloc.seats);
    const named = `${bloc.name} ${count}`;
    // The majority line may cut the block in two. The text takes the part that shows more of it.
    const parts = line > from && line < to ? [{ start: from, end: line }, { start: line, end: to }] : [{ start: from, end: to }];
    const fitsIn = ({ start, end }: { start: number; end: number }, label: string, width: number) => estimateTextWidth(label) + 14 <= ((end - start) / 100) * width;
    const shows = (part: { start: number; end: number }) =>
      [count, named].reduce((sum, label) => sum + Number(fitsIn(part, label, LAYOUT_WIDTH.narrow)) + Number(fitsIn(part, label, LAYOUT_WIDTH.wide)), 0);
    const part = parts.reduce((best, other) => (shows(other) > shows(best) ? other : best));
    const { start } = part;
    const fits = (label: string, width: number) => fitsIn(part, label, width);
    return {
      bloc,
      from,
      to,
      start,
      count,
      color: colorOf(bloc),
      counted: fits(count, LAYOUT_WIDTH.narrow) ? "always" : fits(count, LAYOUT_WIDTH.wide) ? "wide" : "never",
      named: fits(named, LAYOUT_WIDTH.narrow) ? "always" : fits(named, LAYOUT_WIDTH.wide) ? "wide" : "never",
    };
  });
  const printed = (id: string) => {
    const named = segments.find(({ bloc }) => bloc.id === id)?.named;
    return named === "always" ? LAYOUTS : named === "wide" ? (["wide", "roomy"] as const) : [];
  };
  return (
    <ChartFigure {...text} table={table} marks={marks} offChart={problems} dimOthers legend={<SeatLegend reading={reading} colorOf={colorOf} printed={printed} />}>
      <Plot
        height={HEIGHT}
        x={{ scale: x }}
        rules={total > 1 ? [{ axis: "x", at: line, label: majority ?? majorityLabel(reading) }] : []}
        labels={segments.map(({ bloc, start, count, color, counted, named }) =>
          counted === "never" ? null : (
            <PlotLabel key={bloc.id} x={start} y={50} dx={8} align="start" onFill={color} wideOnly={counted === "wide"}>
              {named === "never" ? null : <span data-wide-only={named === "wide" ? "" : undefined}>{bloc.name} </span>}
              {count}
            </PlotLabel>
          ),
        )}
      >
        {segments.map(({ bloc, from, to, color }) =>
          color ? (
            <PlotBar key={bloc.id} x0={from} x1={to} color={color} mark={bloc.id} at={from / 100} />
          ) : (
            <PlotBar key={bloc.id} x0={from} x1={to} y0={2} y1={98} look="outline" mark={bloc.id} />
          ),
        )}
      </Plot>
    </ChartFigure>
  );
}
