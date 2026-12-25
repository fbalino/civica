import { ChartArrival, PlotBar } from "@/components/charts";
import { CHART_FAINT, formatChartValue, needsEdge } from "@/lib/charts";
import { round2 } from "@/lib/charts/measure";
import { chamberColors, isFilled, readChamber, type Chamber } from "../power/chamber";

/** The page shows between plain bars but not around edged ones: a pixel of this height evens them out. */
const EDGE = 9;

interface SeatStripProps {
  chamber: Chamber;
}

/**
 * Who holds a chamber, as one thin bar: the largest party first, then the
 * others in order, with the line where a majority starts. Only the largest has
 * a color, because the words beside the bar name it and nobody else. Everyone
 * is named to assistive technology here, and to every reader where the chamber
 * has its own figure.
 */
export function SeatStrip({ chamber }: SeatStripProps) {
  const { blocs, name: title, needed, noMajority, problem, total } = readChamber(chamber);
  if (problem) return null;
  const colorOf = chamberColors([chamber]);
  const starts = blocs.map((_, i) => blocs.slice(0, i).reduce((sum, { seats }) => sum + seats, 0));
  const line = round2((needed / total) * 100);
  const spoken = blocs.map(({ name, seats }) => `${name} ${formatChartValue(seats)}`).join(", ");
  return (
    <ChartArrival className="seat-strip">
      <svg className="chart-svg" role="img" aria-label={`${title}, ${formatChartValue(total)} seats: ${spoken}.${noMajority ? "" : ` ${formatChartValue(needed)} make a majority.`}`}>
        {blocs.map((bloc, i) => {
          const { id, kind, seats } = bloc;
          const [x0, x1] = [(starts[i] / total) * 100, ((starts[i] + seats) / total) * 100];
          if (!isFilled(bloc)) return <PlotBar key={id} x0={x0} x1={x1} y0={EDGE} y1={100 - EDGE} look="outline" />;
          const color = i === 0 && kind !== "remainder" ? colorOf(id) : CHART_FAINT;
          const inset = needsEdge(color) ? EDGE : 0;
          return <PlotBar key={id} x0={x0} x1={x1} y0={inset} y1={100 - inset} color={color} at={x0 / 100} />;
        })}
        {noMajority ? null : <line className="seat-meter__line" x1={`${line}%`} x2={`${line}%`} y1="-3" y2="150%" data-enter="fade" />}
      </svg>
    </ChartArrival>
  );
}
