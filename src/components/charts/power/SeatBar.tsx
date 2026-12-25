import { ChartFigure, Plot, PlotBar, PlotLabel } from "@/components/charts";
import { estimateTextWidth, formatChartValue, LAYOUT_WIDTH, linearScale } from "@/lib/charts";
import { majorityLabel, type Chamber } from "./chamber";
import { drawnBlocs, seatFigure, SeatLegend, type FigureText } from "./seat-figure";

export interface SeatBarProps extends FigureText {
  chamber: Chamber;
}

const HEIGHT = 40;

/** A whole chamber as one bar, for lists of contests and other tight places. The full width is every seat. */
export function SeatBar({ chamber, ...text }: SeatBarProps) {
  const { readings: [reading], colorOf, marks, table } = seatFigure([chamber]);
  const { total, needed, problem } = reading;
  const x = linearScale({ domain: [0, total], ticks: [total], format: { unit: total === 1 ? "seat" : "seats" } });
  const line = x(needed - 0.5);
  const segments = drawnBlocs(reading).map((bloc) => {
    const [from, to] = [x(bloc.from), x(bloc.from + bloc.seats)];
    const count = formatChartValue(bloc.seats);
    const named = `${bloc.name} ${count}`;
    // The majority line may stand where the text would start: begin after it.
    const underLine = line > from && ((line - from) / 100) * LAYOUT_WIDTH.narrow < estimateTextWidth(named) + 14;
    const start = underLine && line < to ? line : from;
    const fits = (label: string, width: number) => estimateTextWidth(label) + 14 <= ((to - start) / 100) * width;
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
  return (
    <ChartFigure {...text} table={table} marks={marks} dimOthers legend={<SeatLegend reading={reading} colorOf={colorOf} />}>
      <Plot
        height={HEIGHT}
        x={{ scale: x }}
        rules={total > 1 ? [{ axis: "x", at: line, label: majorityLabel(reading) }] : []}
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
            <PlotBar key={bloc.id} x0={from} x1={to} color={color} mark={bloc.id} />
          ) : (
            <PlotBar key={bloc.id} x0={from} x1={to} y0={2} y1={98} look="outline" mark={bloc.id} />
          ),
        )}
      </Plot>
      {problem ? <p className="seat-chamber__problem">{problem}</p> : null}
    </ChartFigure>
  );
}
