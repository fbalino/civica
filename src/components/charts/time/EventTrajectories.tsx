import type { ReactNode } from "react";

import {
  ChartFigure,
  Legend,
  Plot,
  PlotAnchor,
  PlotDot,
  PlotLabel,
  PlotLine,
  type ChartFigureProps,
} from "@/components/charts";
import { CHART_INTERVAL, CHART_NEUTRAL, formatChartValue, linearScale, linePath, type ValueFormat } from "@/lib/charts";
import { Panel, panelGutter, PanelStack } from "./PanelStack";

export interface TrajectorySample {
  /** Days from the event; negative before it. */
  day: number;
  value: number;
}

export interface EventTrajectoriesProps extends Pick<ChartFigureProps, "id" | "title" | "headingLevel" | "description" | "source"> {
  /** What day 0 is: "Coup, Feb 1, 2021". */
  event: string;
  /** One panel per measure, all on one scale. */
  rows: readonly { id: string; label: string; samples: readonly TrajectorySample[] }[];
  /** The full range the method allows. */
  range: readonly [low: number, high: number];
  /** Values within this distance of zero count as no change. Drawn as a band. */
  threshold: number;
  /** Days the reading is judged on, shaded and named. */
  window?: { from: number; to: number; label: string };
  format?: ValueFormat;
  notes?: ReactNode;
}

const HEIGHT = 112;
const dayText = (day: number) => (day === 0 ? "Day 0" : `Day ${formatChartValue(day, { signed: true })}`);

/** The sample furthest from zero; the earliest one when several tie. */
export function peakOf(samples: readonly TrajectorySample[]): TrajectorySample | null {
  return samples.reduce<TrajectorySample | null>((peak, sample) => (peak === null || Math.abs(sample.value) > Math.abs(peak.value) ? sample : peak), null);
}

/** Several measures before and after one event, one panel each, with the furthest value of each named. */
export function EventTrajectories({ event, rows, range: [low, high], threshold, window, format = { digits: 1 }, notes, ...frame }: EventTrajectoriesProps) {
  const sorted = rows.map((row) => ({ ...row, samples: [...row.samples].sort((a, b) => a.day - b.day) }));
  const days = [...new Set(sorted.flatMap(({ samples }) => samples.map(({ day }) => day)))].sort((a, b) => a - b);
  if (days.length < 2) return <ChartFigure {...frame} absence={{ status: "missing", reason: "No samples are kept for this event." }} />;
  const signed = (value: number) => formatChartValue(value, { ...format, signed: true });
  const x = linearScale({ domain: [days[0], days[days.length - 1]], ticks: dayTicks(days[0], days[days.length - 1]), format: { signed: true } });
  const y = linearScale({ domain: [low, high], axis: "y", ticks: [low, 0, high], format: { signed: true, digits: undefined } });
  const empty = sorted.filter(({ samples }) => samples.length === 0).map(({ label }) => label);
  return (
    <ChartFigure
      {...frame}
      legend={
        <Legend
          items={[
            { label: `Within ${formatChartValue(threshold)} of zero: no change`, color: CHART_INTERVAL },
            ...(window ? [{ label: window.label, color: "var(--chart-period)" }] : []),
          ]}
        />
      }
      notes={
        <>
          {empty.length > 0 ? <p>No samples are kept for {empty.join(", ")}. That does not mean no effect.</p> : null}
          {notes}
        </>
      }
      marks={days.map((day) => ({
        id: `${day}`,
        title: dayText(day),
        rows: sorted.flatMap(({ label, samples }) => {
          const sample = samples.find((candidate) => candidate.day === day);
          return sample ? [{ label, value: signed(sample.value) }] : [];
        }),
        note: day === 0 ? event : undefined,
      }))}
      table={{
        columns: [{ label: "Day" }, ...sorted.map(({ label }) => ({ label, numeric: true }))],
        rows: days.map((day) => ({
          id: `${day}`,
          cells: [dayText(day), ...sorted.map(({ samples }) => {
            const sample = samples.find((candidate) => candidate.day === day);
            return sample ? signed(sample.value) : "No sample";
          })],
        })),
      }}
    >
      <PanelStack scale={x} gutter={panelGutter([y])} title="Days from the event">
        {sorted.map(({ id, label, samples }, i) => {
          const peak = peakOf(samples);
          const path = linePath(samples, { x: ({ day }) => day, y: ({ value }) => value, xScale: x, yScale: y, maxStep: Infinity });
          return (
            <Panel
              key={id}
              title={label}
              headroom={i === 0}
              aside={peak ? <><div className="time-latest">{signed(peak.value)}</div><div className="time-panel__detail">furthest from zero, {dayText(peak.day).toLowerCase()}</div></> : undefined}
            >
              {peak === null ? (
                <div className="time-panel__absent">No samples kept.</div>
              ) : (
                <Plot
                  height={HEIGHT}
                  y={{ scale: y, grid: false }}
                  spans={window ? [{ kind: "period", from: x(Math.max(window.from, days[0])), to: x(Math.min(window.to, days[days.length - 1])) }] : []}
                  labels={
                    i === 0 && days[0] <= 0 ? <PlotLabel x={x(0)} y={0} dy={-11} align={x(0) > 60 ? "end" : "start"}>{event}</PlotLabel> : undefined
                  }
                >
                  <rect x="0" width="100%" y={`${y(threshold)}%`} height={`${Math.round((y(-threshold) - y(threshold)) * 100) / 100}%`} fill={CHART_INTERVAL} />
                  <g className="chart-grid">{y.ticks.map(({ at }) => <line key={at} x1="0" x2="100%" y1={`${at}%`} y2={`${at}%`} />)}</g>
                  {days[0] <= 0 ? <line className="time-event" x1={`${x(0)}%`} x2={`${x(0)}%`} y1="0" y2="100%" /> : null}
                  {days.map((day) => <PlotAnchor key={day} x={x(day)} mark={`${day}`} />)}
                  <PlotLine d={path.d} color={CHART_NEUTRAL} />
                  <PlotDot x={x(peak.day)} y={y(peak.value)} r={4} />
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
