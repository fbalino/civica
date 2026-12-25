import type { CSSProperties } from "react";

import { ChartFigure } from "@/components/charts";
import { formatChartValue, round2 } from "@/lib/charts";
import { majorityLabel, type Chamber, type ChamberReading } from "./chamber";
import { drawnBlocs, seatFigure, SeatLegend, type FigureText, type SeatFigure } from "./seat-figure";
import { planChambers, SEAT_MAX, type BlocLabel, type ChamberPlan, type SeatForm, type Seating } from "./seating";

export interface SeatChartProps extends FigureText {
  /** One chamber, or two that are compared at the same seat size. */
  chambers: readonly [Chamber] | readonly [Chamber, Chamber];
  /** `grid` suits small chambers and tight spaces. Default `hemicycle`. */
  form?: SeatForm;
}

/**
 * Every seat of a chamber, grouped by party from the largest at the left. The
 * tick marks where a majority is reached. The bracket inside the arc runs over
 * the seats the largest party holds and on, dashed, to that point.
 */
export function SeatChart({ chambers, form = "hemicycle", ...text }: SeatChartProps) {
  const { readings, colorOf, marks, table } = seatFigure(chambers);
  const plans = planChambers(readings.map((reading) => ({ total: reading.total, blocs: reading.blocs, majorityText: majorityLabel(reading) })), form);
  const most = (pick: (plan: ChamberPlan) => number) => Math.max(...plans.map(pick));
  const style = {
    "--seats-widest": most(({ plan }) => plan.width),
    "--seats-together": round2(plans.reduce((sum, { plan }) => sum + plan.width, 0)),
    "--seat-max": `${SEAT_MAX}px`,
    "--narrow-left": `${most(({ narrow }) => narrow.left)}px`,
    "--narrow-right": `${most(({ narrow }) => narrow.right)}px`,
    "--wide-left": `${most(({ wide }) => wide.left)}px`,
    "--wide-right": `${most(({ wide }) => wide.right)}px`,
    "--names-together": `${plans.reduce((sum, { wide }) => sum + wide.left + wide.right, 0)}px`,
  } as CSSProperties;
  return (
    <ChartFigure {...text} table={table} marks={marks} dimOthers>
      <div className="seat-chart">
        <div className="seat-chart__chambers" data-count={plans.length} data-form={form} style={style}>
          {readings.map((reading, i) => (
            <ChamberDrawing key={reading.id} reading={reading} plan={plans[i]} colorOf={colorOf} />
          ))}
        </div>
      </div>
    </ChartFigure>
  );
}

function ChamberDrawing({ reading, plan: { plan, narrow, wide }, colorOf }: { reading: ChamberReading; plan: ChamberPlan; colorOf: SeatFigure["colorOf"] }) {
  const { name, total, problem } = reading;
  const groups = drawnBlocs(reading).map((bloc) => ({
    bloc,
    seats: plan.seats.slice(bloc.from, bloc.from + bloc.seats),
    color: colorOf(bloc),
  }));
  const style = {
    "--seats-wide": plan.width,
    "--seats-high": plan.height,
    "--own-left": `${wide.left}px`,
    "--own-right": `${wide.right}px`,
  } as CSSProperties;
  return (
    <div className="seat-chamber" style={style}>
      <div className="seat-chamber__name">
        {name} <span>{formatChartValue(total)} {total === 1 ? "seat" : "seats"}</span>
      </div>
      <div className="seat-chamber__stage">
        <div className="seat-chamber__drawing">
          <svg viewBox={`0 0 ${plan.width} ${plan.height}`} width="100%" height="100%" aria-hidden="true" focusable="false">
            {groups.map(({ bloc, seats, color }) => (
              <g key={bloc.id} className={color ? "seat-bloc" : "seat-bloc seat-bloc--open"} style={color ? ({ "--chart-mark": color } as CSSProperties) : undefined}>
                {seats.map((seat, i) => <path key={i} d={bench(seat, plan.hollow ? 0.32 : 0.4)} data-mark={bloc.id} />)}
              </g>
            ))}
            {plan.majority ? <path className="seat-majority" d={plan.majority.d} /> : null}
            <Bracket plan={plan} reading={reading} />
          </svg>
          <div aria-hidden="true">
            {plan.majority ? (
              <span className="seat-label seat-label--majority" style={place(plan, plan.majority.label)}>{majorityLabel(reading)}</span>
            ) : null}
            {narrow.labels.map((label) => <BlocName key={label.id} plan={plan} label={label} layout="narrow" />)}
            {wide.labels.map((label) => <BlocName key={label.id} plan={plan} label={label} layout="wide" />)}
          </div>
        </div>
      </div>
      <SeatLegend reading={reading} colorOf={colorOf} />
      {problem ? <p className="seat-chamber__problem">{problem}</p> : null}
    </div>
  );
}

const place = ({ width, height }: Seating, { x, y }: { x: number; y: number }): CSSProperties => ({
  left: `${round2((x / width) * 100)}%`,
  top: `${round2((y / height) * 100)}%`,
});

function BlocName({ plan, label, layout }: { plan: Seating; label: BlocLabel; layout: "narrow" | "wide" }) {
  return (
    <span className="seat-label" data-align={label.align} data-layout={layout} data-mark={label.id} style={{ ...place(plan, label), "--dx": `${label.dx}px`, "--dy": `${label.dy}px` } as CSSProperties}>
      {label.text}
    </span>
  );
}

/** The held seats, then what is missing up to a majority, as an arc inside the hollow. */
function Bracket({ plan: { hollow, seats }, reading: { held, needed } }: { plan: Seating; reading: ChamberReading }) {
  if (!hollow || held === null || hollow.radius < 1.4) return null;
  const radius = hollow.radius - 0.3;
  const turnAfter = (count: number) => (count >= seats.length ? 90 : (seats[count - 1].angle + seats[count].angle) / 2);
  const point = (turn: number, reach = radius) => {
    const angle = (turn * Math.PI) / 180;
    return `${round2(hollow.cx + Math.sin(angle) * reach)} ${round2(hollow.cy - Math.cos(angle) * reach)}`;
  };
  const arc = (from: number, to: number) => `M${point(from)}A${round2(radius)} ${round2(radius)} 0 0 1 ${point(to)}`;
  const [end, line] = [turnAfter(held), turnAfter(needed - 1)];
  return (
    <>
      <path className="seat-bracket" d={arc(-90, end)} />
      <path className="seat-majority" d={`M${point(line, radius + 0.25)}L${point(line, radius - 0.35)}`} />
      {end < line ? <path className="seat-bracket seat-bracket--missing" d={arc(end, line)} /> : null}
    </>
  );
}

/** An upright bench turned to face the floor, or a square in a grid, as a closed path. */
function bench({ x, y, angle }: Seating["seats"][number], across: number): string {
  const turn = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const corner = (dx: number, dy: number) => `${round2(x + dx * cos - dy * sin)} ${round2(y + dx * sin + dy * cos)}`;
  const deep = 0.4;
  return `M${corner(-across, -deep)}L${corner(across, -deep)} ${corner(across, deep)} ${corner(-across, deep)}Z`;
}
