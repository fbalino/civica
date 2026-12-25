import { useId, type CSSProperties } from "react";

import { ChartFigure, type FigureText } from "@/components/charts";
import { formatChartValue, needsEdge, round2 } from "@/lib/charts";
import { majorityLabel, readChamber, type Chamber, type ChamberReading } from "./chamber";
import { drawnBlocs, seatFigure, SeatList, type SeatFigure } from "./seat-figure";
import { planChambers, SEAT_MAX, TICK, type BlocLabel, type ChamberPlan, type SeatForm, type Seating } from "./seating";

export interface SeatChartProps extends FigureText {
  /** One chamber, or two that are compared at the same seat size. */
  chambers: readonly [Chamber] | readonly [Chamber, Chamber];
  /** `grid` suits small chambers and tight spaces. Default `hemicycle`. */
  form?: SeatForm;
  /**
   * Chambers in the neighbouring figures of one comparison. A seat then has the
   * same size in all of them, so a larger chamber looks larger. The figures
   * must stand in columns of one width.
   */
  alongside?: readonly Chamber[];
}

/**
 * Every seat of a chamber, grouped by party from the largest at the left, with
 * the parties listed under it. Two ticks follow the last seat a majority
 * needs; the bracket over the arc spans the seats the largest party is short.
 */
export function SeatChart({ chambers, form = "hemicycle", alongside = [], ...text }: SeatChartProps) {
  const base = useId().replace(/\W/g, "");
  const { readings, colorOf, marks, table, problems } = seatFigure(chambers);
  const compared = planChambers(
    [...readings, ...alongside.map(readChamber)].map((reading) => ({ total: reading.total, blocs: reading.blocs, majorityText: majorityLabel(reading), noMajority: reading.noMajority, bracket: isShort(reading) ? ([reading.held! / reading.total, reading.needed / reading.total] as const) : undefined })),
    form,
    alongside.length > 0,
  );
  const plans = compared.slice(0, readings.length);
  const most = (pick: (plan: ChamberPlan) => number) => Math.max(...compared.map(pick));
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
        <div className="seat-chart__chambers" data-count={alongside.length > 0 ? "column" : plans.length} data-form={form} style={style}>
          {readings.map((reading, i) => (
            <ChamberDrawing key={reading.id} id={`${base}${i}`} reading={reading} plan={plans[i]} colorOf={colorOf} top={alongside.length > 0 ? TOP : undefined} />
          ))}
        </div>
      </div>
    </ChartFigure>
  );
}

/** Of several chambers one under another on a phone, the list keeps so many parties. The table has them all. */
const TOP = 3;

function ChamberDrawing({ id, reading, plan: { plan, totalInside, narrow, wide }, colorOf, top }: { id: string; reading: ChamberReading; plan: ChamberPlan; colorOf: SeatFigure["colorOf"]; top?: number }) {
  const { name, total } = reading;
  const count = `${formatChartValue(total)} ${total === 1 ? "seat" : "seats"}`;
  // In a small chamber the total would stand on the seats, and the inner tick would cut it.
  const inside = totalInside.narrow || totalInside.wide ? layoutOf(totalInside.narrow, totalInside.wide) : null;
  const groups = drawnBlocs(reading).map((bloc) => ({
    bloc,
    seats: plan.seats.slice(bloc.from, bloc.from + bloc.seats),
    color: colorOf(bloc, reading),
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
        {name}
        {totalInside.narrow && totalInside.wide ? null : <span data-layout={layoutOf(!totalInside.narrow, !totalInside.wide)}> {count}</span>}
      </div>
      <div className="seat-chamber__stage">
        <div className="seat-chamber__drawing">
          <svg viewBox={`0 0 ${plan.width} ${plan.height}`} width="100%" height="100%" aria-hidden="true" focusable="false">
            {groups.map(({ bloc, seats, color }, i) => {
              const at = { "--at": round2(bloc.from / total) };
              // One path for a whole bloc: a chamber of 800 seats is a handful of elements.
              return color ? (
                <g key={bloc.id} className="seat-bloc" data-mark={bloc.id} data-edge={needsEdge(color) ? "" : undefined} data-enter="pop" style={{ ...at, "--chart-mark": color } as CSSProperties}>
                  <use className="seat-bloc__reach" href={`#${id}b${i}`} />
                  {needsEdge(color) ? <use className="seat-bloc__edge" href={`#${id}b${i}`} /> : null}
                  <path id={`${id}b${i}`} d={seats.map(seatDot).join("")} />
                </g>
              ) : (
                <path key={bloc.id} className="seat-bloc seat-bloc--open" data-mark={bloc.id} data-enter="fade" style={at as CSSProperties} d={seats.map(openSeat).join("")} />
              );
            })}
            {plan.majority ? <path className="seat-majority" d={plan.majority.d} data-enter="fade" style={{ "--at": 1 } as CSSProperties} /> : null}
            {plan.majority?.inner && inside ? <path className="seat-majority" d={plan.majority.inner} data-layout={inside} data-enter="fade" style={{ "--at": 1 } as CSSProperties} /> : null}
            <Bracket plan={plan} reading={reading} />
          </svg>
          <div aria-hidden="true">
            {plan.hollow && inside ? (
              <span className="seat-chamber__count" data-layout={inside} style={{ ...place(plan, { x: plan.hollow.cx, y: plan.height }), "--seats-hollow": plan.hollow.radius } as CSSProperties}>
                <b>{formatChartValue(total)}</b> {total === 1 ? "seat" : "seats"}
              </span>
            ) : null}
            {plan.majority ? (
              <span className="seat-label seat-label--majority" style={place(plan, plan.majority.label)}>{majorityLabel(reading)}</span>
            ) : null}
            {narrow.labels.map((label) => <BlocName key={label.id} plan={plan} label={label} layout="narrow" />)}
            {wide.labels.map((label) => <BlocName key={label.id} plan={plan} label={label} layout="wide" />)}
          </div>
        </div>
      </div>
      <SeatList reading={reading} colorOf={colorOf} top={top} />
    </div>
  );
}

/** For a part shown in only one of the two layouts. */
const layoutOf = (narrow: boolean, wide: boolean) => (narrow && wide ? "both" : narrow ? "narrow" : "wide");

const place = ({ width, height }: Seating, { x, y }: { x: number; y: number }): CSSProperties => ({
  left: `${round2((x / width) * 100)}%`,
  top: `${round2((y / height) * 100)}%`,
});

function BlocName({ plan, label, layout }: { plan: Seating; label: BlocLabel; layout: "narrow" | "wide" }) {
  return (
    <span className="seat-label" data-align={label.align} data-layout={layout} data-mark={label.id} style={{ ...place(plan, label), "--dx": `${label.dx}px`, "--dy": `${label.dy}px` } as CSSProperties}>
      {label.text.slice(0, label.text.lastIndexOf(" ") + 1)}
      <b>{label.text.slice(label.text.lastIndexOf(" ") + 1)}</b>
    </span>
  );
}

/** Whether the record can say how many seats the largest party is short of a majority. */
const isShort = ({ held, measured, needed }: ChamberReading) => held !== null && measured && held < needed;

/** Over the arc, from the last seat held to the majority line: the seats the largest party is short. */
function Bracket({ plan: { hollow, width, majority }, reading }: { plan: Seating; reading: ChamberReading }) {
  const { held, total } = reading;
  if (!hollow || !majority || held === null || !isShort(reading)) return null;
  const [inner, outer] = [width / 2 + 0.1, width / 2 + TICK - 0.1];
  const point = (share: number, reach: number) => {
    const angle = Math.PI * (1 - share);
    return `${round2(hollow.cx + Math.cos(angle) * reach)} ${round2(hollow.cy - Math.sin(angle) * reach)}`;
  };
  return (
    <path
      className="seat-bracket"
      data-enter="fade"
      style={{ "--at": 1 } as CSSProperties}
      d={`M${point(held / total, inner)}L${point(held / total, outer)}A${round2(outer)} ${round2(outer)} 0 0 1 ${majority.label.x} ${majority.label.y}`}
    />
  );
}

/** Half a seat, in seat widths. `.seat-bloc` strokes with twice this. */
const RADIUS = 0.42;

type Seat = Seating["seats"][number];
/** A line too short to see, whose round ends make it a dot. */
const seatDot = ({ x, y }: Seat) => `M${x} ${y}h.01`;
/** ".42": a chamber can have 3,000 open seats, and each is written out. */
const SHORT = `${RADIUS}`.slice(1);
/** The same dot as an outline: one arc from its top almost back to it. */
const openSeat = ({ x, y }: Seat) => `M${x} ${round2(y - RADIUS)}a${SHORT}${SHORT} 0 1 0 .01 0z`;
