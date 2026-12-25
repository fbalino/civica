import {
  axisGutter,
  ChartFigure,
  Legend,
  Plot,
  PlotAnchor,
  PlotDot,
  PlotLabel,
  PlotLine,
  type FigureText,
} from "@/components/charts";
import { CHART_AMOUNT, formatChartValue, joinWords, linearScale, linePath, type ValueFormat } from "@/lib/charts";
import { Panel, PanelStack } from "./PanelStack";

export interface TrajectorySample {
  /** Days from the event; negative before it. */
  day: number;
  /** null: that day was looked at and has no value. The line stops there. */
  value: number | null;
}

type Reading = TrajectorySample & { value: number };
type DayWindow = { from: number; to: number };

export interface EventTrajectoriesProps extends FigureText {
  /** What day 0 is: "Coup, Feb 1, 2021". */
  event: string;
  /** One panel per measure, all on one scale. */
  rows: readonly { id: string; label: string; samples: readonly TrajectorySample[] }[];
  /** The full range the method allows. */
  range: readonly [low: number, high: number];
  /** A band around zero, and what the method says about a value inside it. */
  band: { within: number; label: string };
  /**
   * Days the reading is judged on, shaded and named. The furthest value of a
   * measure is then the furthest inside it, so the drawing never points at a
   * day the method does not judge.
   */
  window?: DayWindow & { label: string };
  format?: ValueFormat;
}

const HEIGHT = 112;
const dayText = (day: number) => (day === 0 ? "Day 0" : `Day ${formatChartValue(day, { signed: true })}`);

/** The sample furthest from zero, inside the window when there is one; the earliest when several tie. */
export function peakOf(samples: readonly TrajectorySample[], window?: DayWindow): Reading | null {
  const judged = window ? samples.filter(({ day }) => day >= window.from && day <= window.to) : samples;
  return judged.filter(isReading).reduce<Reading | null>((peak, sample) => (peak === null || Math.abs(sample.value) > Math.abs(peak.value) ? sample : peak), null);
}

const isReading = (sample: TrajectorySample): sample is Reading => sample.value !== null;

/**
 * Several measures before and after one event, one panel each, with the
 * furthest value of each named. Every sampled day carries a dot: between two
 * of them the line only joins what was measured.
 */
export function EventTrajectories({ event, rows, range: [low, high], band, window, format = { digits: 1 }, notes, ...frame }: EventTrajectoriesProps) {
  const sorted = rows.map((row) => ({ ...row, samples: [...row.samples].sort((a, b) => a.day - b.day) }));
  const days = [...new Set(sorted.flatMap(({ samples }) => samples.map(({ day }) => day)))].sort((a, b) => a - b);
  if (!sorted.some(({ samples }) => samples.some(isReading))) return <ChartFigure {...frame} notes={notes} absence={{ status: "missing", reason: "No samples are kept for this event." }} />;
  const signed = (value: number) => formatChartValue(value, { ...format, signed: true });
  // One sampled day still needs an axis around it, with the event on it.
  const [first, last] = days.length > 1 ? [days[0], days[days.length - 1]] : [Math.min(0, days[0]) - 1, Math.max(0, days[0]) + 1];
  const x = linearScale({ domain: [first, last], ticks: dayTicks(first, last), format: { signed: true } });
  const y = linearScale({ domain: [low, high], axis: "y", ticks: [low, 0, high], format: { signed: true, digits: undefined } });
  const gutter = axisGutter(y);
  const drawn = sorted.filter(({ samples }) => samples.some(isReading));
  const empty = sorted.filter((row) => !drawn.includes(row)).map(({ label }) => label);
  const onAxis = first <= 0 && last >= 0;
  return (
    <ChartFigure
      {...frame}
      legend={
        <Legend
          items={[
            { label: band.label, color: "var(--time-still)" },
            ...(window ? [{ label: window.label, color: "var(--rule-mid)", shape: "frame" as const }] : []),
          ]}
        />
      }
      notes={
        <>
          {empty.length > 0 ? <p>No samples are kept for {joinWords(empty)}. That does not mean no effect.</p> : null}
          {notes}
        </>
      }
      marks={days.map((day) => ({
        id: `${day}`,
        title: dayText(day),
        rows: sorted.flatMap(({ label, samples }) => {
          const sample = samples.find((candidate) => candidate.day === day);
          return sample && isReading(sample) ? [{ label, value: signed(sample.value) }] : [];
        }),
        note: day === 0 ? event : undefined,
      }))}
      table={{
        columns: [{ label: "Day" }, ...sorted.map(({ label }) => ({ label, numeric: true }))],
        rows: days.map((day) => ({
          id: `${day}`,
          cells: [dayText(day), ...sorted.map(({ samples }) => {
            const sample = samples.find((candidate) => candidate.day === day);
            return sample ? (isReading(sample) ? signed(sample.value) : "No value") : "No sample";
          })],
        })),
      }}
    >
      <PanelStack scale={x} gutter={gutter} title="Days from the event">
        {sorted.map((row) => {
          const { id, label, samples } = row;
          const peak = peakOf(samples, window);
          const still = samples.filter(isReading).every(({ value }) => value === 0);
          const path = linePath(samples, { x: ({ day }) => day, y: ({ value }) => value, xScale: x, yScale: y, maxStep: Infinity });
          return (
            <Panel
              key={id}
              title={label}
              headroom={row === drawn[0]}
              aside={
                peak === null ? undefined : peak.value === 0 ? (
                  <><div className="time-latest">0</div><div className="time-panel__detail">{still ? "on every sampled day" : "on every day judged"}</div></>
                ) : (
                  <><div className="time-latest">{signed(peak.value)}</div><div className="time-panel__detail">{window ? "furthest while judged" : "furthest from zero"}, {dayText(peak.day).toLowerCase()}</div></>
                )
              }
            >
              {!samples.some(isReading) ? (
                <div className="time-panel__absent">No samples kept.</div>
              ) : (
                <Plot
                  height={HEIGHT}
                  start={gutter}
                  y={{ scale: y, grid: false }}
                  spans={window ? [{ kind: "period", from: x(Math.max(window.from, first)), to: x(Math.min(window.to, last)) }] : []}
                  labels={
                    row === drawn[0] && onAxis ? <PlotLabel x={x(0)} y={0} dy={-11} align={x(0) > 60 ? "end" : "start"}>{event}</PlotLabel> : undefined
                  }
                >
                  <rect x="0" width="100%" y={`${y(band.within)}%`} height={`${Math.round((y(-band.within) - y(band.within)) * 100) / 100}%`} fill="var(--time-still)" />
                  <g className="chart-grid">{y.ticks.map(({ at }) => <line key={at} x1="0" x2="100%" y1={`${at}%`} y2={`${at}%`} />)}</g>
                  {onAxis ? <line className="time-event" x1={`${x(0)}%`} x2={`${x(0)}%`} y1="0" y2="100%" /> : null}
                  {days.map((day) => <PlotAnchor key={day} x={x(day)} mark={`${day}`} />)}
                  <PlotLine d={path.d} color={CHART_AMOUNT} />
                  {path.points.filter(({ row: sample }) => sample.day !== peak?.day).map((point) => <PlotDot key={point.x} x={point.x} y={point.y} r={2} at={point.x / 100} />)}
                  {peak ? <PlotDot x={x(peak.day)} y={y(peak.value)} r={peak.value === 0 ? 2 : 4.5} at={1} /> : null}
                </Plot>
              )}
            </Panel>
          );
        })}
      </PanelStack>
    </ChartFigure>
  );
}

/** Multiples of 30, 60 or 90 days, always through day 0. */
function dayTicks(first: number, last: number): number[] {
  const step = [5, 10, 30, 60, 90, 180, 365].find((candidate) => (last - first) / candidate <= 7) ?? 730;
  const ticks: number[] = [];
  for (let day = Math.ceil(first / step) * step; day <= last; day += step) ticks.push(day || 0);
  return ticks;
}
