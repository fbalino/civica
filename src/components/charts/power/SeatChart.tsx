import { useId, type CSSProperties } from "react";

import { ChartFigure, type FigureText } from "@/components/charts";
import { formatChartValue, round2, type Layout } from "@/lib/charts";
import { majorityLabel, type Chamber, type ChamberReading } from "./chamber";
import { drawnBlocs, seatFigure, SeatLegend, type SeatFigure } from "./seat-figure";
import { planChambers, SEAT_MAX, type BlocLabel, type ChamberPlan, type SeatForm, type Seating } from "./seating";

export interface SeatChartProps extends FigureText {
  /** One chamber, or two that are compared at the same seat size. */
  chambers: readonly [Chamber] | readonly [Chamber, Chamber];
  /** `grid` suits small chambers and tight spaces. Default `hemicycle`. */
  form?: SeatForm;
}

/**
 * Every seat of a chamber, grouped by party from the largest at the left. The
 * tick follows the last seat a majority needs. The bracket inside the arc runs
 * over the seats the largest party holds and on, dashed, to that point.
 */
export function SeatChart({ chambers, form = "hemicycle", ...text }: SeatChartProps) {
  const base = useId().replace(/\W/g, "");
  const { readings, colorOf, marks, table, problems } = seatFigure(chambers);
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
    <ChartFigure {...text} table={table} marks={marks} offChart={problems} dimOthers>
      <div className="seat-chart">
        <div className="seat-chart__chambers" data-count={plans.length} data-form={form} style={style}>
          {readings.map((reading, i) => (
            <ChamberDrawing key={reading.id} id={`${base}${i}`} reading={reading} plan={plans[i]} colorOf={colorOf} />
          ))}
        </div>
      </div>
    </ChartFigure>
  );
}

function ChamberDrawing({ id, reading, plan: { plan, narrow, wide }, colorOf }: { id: string; reading: ChamberReading; plan: ChamberPlan; colorOf: SeatFigure["colorOf"] }) {
  const { name, total } = reading;
  const groups = drawnBlocs(reading).map((bloc) => ({
    bloc,
    seats: plan.seats.slice(bloc.from, bloc.from + bloc.seats),
    color: colorOf(bloc),
  }));
  const across = plan.hollow ? 0.32 : 0.4;
  const printed = (bloc: string): Layout[] => {
    const whole = `${reading.blocs.find((each) => each.id === bloc)?.name} `;
    const has = (labels: readonly BlocLabel[]) => labels.some((label) => label.id === bloc && label.text.startsWith(whole));
    return [...(has(narrow.labels) ? (["narrow"] as const) : []), ...(has(wide.labels) ? (["wide", "roomy"] as const) : [])];
  };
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
            {groups.map(({ bloc, seats, color }, i) => {
              const at = { "--at": round2(bloc.from / total) };
              // One path for a whole bloc: a chamber of 800 seats is a handful of elements.
              return color ? (
                <g key={bloc.id} className="seat-bloc" data-mark={bloc.id} data-enter="pop" style={{ ...at, "--chart-mark": color } as CSSProperties}>
                  <path id={`${id}b${i}`} d={seats.map((seat) => bench(seat, across)).join("")} />
                  <use className="seat-bloc__reach" href={`#${id}b${i}`} />
                </g>
              ) : (
                <path key={bloc.id} className="seat-bloc seat-bloc--open" data-mark={bloc.id} data-enter="fade" style={at as CSSProperties} d={seats.map((seat) => openBench(seat, across)).join("")} />
              );
            })}
            {plan.majority ? <path className="seat-majority" d={plan.majority.d} data-enter="fade" style={{ "--at": 1 } as CSSProperties} /> : null}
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
      <SeatLegend reading={reading} colorOf={colorOf} printed={printed} />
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

/**
 * The held seats, then what is missing up to a majority, as an arc inside the
 * hollow. It is a scale of the whole chamber, so two seats short always show:
 * seats in different rows can stand at almost the same angle.
 */
function Bracket({ plan: { hollow }, reading: { held, needed, total } }: { plan: Seating; reading: ChamberReading }) {
  if (!hollow || held === null || hollow.radius < 1.4) return null;
  const radius = hollow.radius - 0.3;
  const turnAfter = (count: number) => (count / total) * 180 - 90;
  const point = (turn: number, reach = radius) => {
    const angle = (turn * Math.PI) / 180;
    return `${round2(hollow.cx + Math.sin(angle) * reach)} ${round2(hollow.cy - Math.cos(angle) * reach)}`;
  };
  const arc = (from: number, to: number) => `M${point(from)}A${round2(radius)} ${round2(radius)} 0 0 1 ${point(to)}`;
  const [end, line] = [turnAfter(held), turnAfter(needed)];
  return (
    <g data-enter="fade" style={{ "--at": 1 } as CSSProperties}>
      <path className="seat-bracket" d={`${arc(-90, end)}M${point(end, radius + 0.15)}L${point(end, radius - 0.15)}`} />
      <path className="seat-majority" d={`M${point(line, radius + 0.25)}L${point(line, radius - 0.35)}`} />
      {end < line ? <path className="seat-bracket seat-bracket--missing" d={arc(end, line)} /> : null}
    </g>
  );
}

/** Depth of a bench, in seat widths. `.seat-bloc` strokes with it. */
const DEPTH = 0.8;

const turned = ({ angle }: Seating["seats"][number]) => {
  const turn = (angle * Math.PI) / 180;
  return { cos: Math.cos(turn), sin: Math.sin(turn) };
};

/** An upright bench turned to face the floor, or a square in a grid: a short line as thick as the bench is deep. */
function bench(seat: Seating["seats"][number], across: number): string {
  const { cos, sin } = turned(seat);
  return `M${round2(seat.x - across * cos)} ${round2(seat.y - across * sin)}l${round2(2 * across * cos)} ${round2(2 * across * sin)}`;
}

/** The same bench as an outline. */
function openBench(seat: Seating["seats"][number], across: number): string {
  const { cos, sin } = turned(seat);
  const corner = (dx: number, dy: number) => `${round2(seat.x + dx * cos - dy * sin)} ${round2(seat.y + dx * sin + dy * cos)}`;
  const deep = DEPTH / 2;
  return `M${corner(-across, -deep)}L${corner(across, -deep)} ${corner(across, deep)} ${corner(-across, deep)}Z`;
}
