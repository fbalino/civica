import type { CSSProperties } from "react";

import { ChartFigure, Legend, Plot, PlotAnchor, PlotDot, PlotLabel, type FigureText, type LegendItem } from "@/components/charts";
import {
  CHART_INTERVAL,
  CHART_SELECTED,
  CHART_TEXT,
  formatChartValue,
  LAYOUT_WIDTH,
  publisherColor,
  round2,
  stackLabels,
  type StackedLabel,
  type ValueLabel,
} from "@/lib/charts";
import { extremeText } from "./summary";
import { figureNotes, intervalText, nativeScale, type NativeScale } from "./figure";

/** One publisher's estimate for one country, with the interval it publishes. */
export interface CurveValue {
  key: string;
  name: string;
  value: number;
  interval?: { low: number; high: number };
}

export interface IntervalCurveProps extends FigureText {
  /** What the estimate measures. Heads the value axis and names it in readings. */
  measure: string;
  /** Gives the marks the color the publisher keeps on every page. */
  publisher: string;
  scale: NativeScale;
  /** As the publisher calls it. Left out where it publishes none. */
  intervalName?: string;
  values: readonly CurveValue[];
  /** The country the figure is about. Its interval runs on as a band, so the reader sees which others it touches. */
  selected?: string;
  /** Everyone who could have a value, such as 194 sovereign states. */
  population: { count: number; name: string };
  /**
   * `all`: every country can be pointed at, and the table lists them.
   * `selected`: the others are context, and `table` says where they are listed. Without a `selected` country the two ends are named.
   */
  readable?: "all" | "selected";
  /** Where the whole table is, when only one country can be read here. */
  table?: { href: string; label: string };
}

const HEIGHT = 200;
const LINE = CHART_TEXT.line;
const CLEAR = 6;

/**
 * Every country in the order of its estimate, each with the publisher's
 * interval. The line always rises to the right, towards more of what is measured. The slope shows how the world is spread over the publisher's full
 * scale; the bars show how little separates neighbours.
 */
export function IntervalCurve({ measure, publisher, scale: native, intervalName, values, selected, population, readable = "all", table, notes, ...text }: IntervalCurveProps) {
  if (values.length === 0) {
    return <ChartFigure {...text} notes={notes} absence={{ status: "missing", reason: `None of the ${population.count} ${population.name} has a value.` }} />;
  }
  if (values.length > population.count) throw new RangeError(`${values.length} values for ${population.count} ${population.name}`);
  const { format } = native;
  const print = (value: number) => formatChartValue(value, format);
  const sorted = [...values].sort((a, b) => (native.fromHigh ? b.value - a.value : a.value - b.value) || (a.name < b.name ? -1 : 1));
  const spans = sorted.flatMap(({ interval }) => (interval ? [interval.low, interval.high] : []));
  const y = nativeScale({ ...native, ticks: native.ticks ?? 3 }, spans, "y");
  const x = (index: number) => round2(((index + 0.5) / sorted.length) * 100);
  const color = publisherColor(publisher);
  const chosenAt = sorted.findIndex(({ key }) => key === selected);
  const chosen = chosenAt < 0 ? undefined : sorted[chosenAt];
  // Without a subject the two ends of the line are named instead.
  const named: ValueLabel[] = chosen
    ? [{ key: chosen.key, at: x(chosenAt), label: `${chosen.name} ${print(chosen.value)}`, strong: true }]
    : [0, sorted.length - 1].map((index) => ({ key: sorted[index].key, at: x(index), label: extremeText(sorted.filter(({ value }) => value === sorted[index].value), print) }));
  const names = { wide: stackLabels(named, LAYOUT_WIDTH.wide), narrow: stackLabels(named, LAYOUT_WIDTH.narrow) };
  const band = Math.max(names.wide.lines, names.narrow.lines) * LINE + CLEAR;
  const height = band + HEIGHT;
  // The names stand above the scale, inside the same drawing, so that a pointer can run from one to the other.
  const units = (pixels: number) => round2((pixels / height) * 100);
  const down = (value: number) => round2(units(band) + (y(value) / 100) * (100 - units(band)));
  const shifted = { ticks: y.ticks.map(({ at, label }) => ({ at: round2(units(band) + (at / 100) * (100 - units(band))), label })) };
  const indexOf = new Map(sorted.map(({ key }, index) => [key, index]));
  const context = sorted.flatMap((item, index) => (item === chosen ? [] : [{ ...item, index }]));
  const missing = population.count - values.length;
  const readings = readable === "all" ? sorted : chosen ? [chosen] : [];
  const legend: LegendItem[] = [
    ...(chosen ? [{ label: chosen.name, color: CHART_SELECTED, shape: "dot" as const }] : []),
    { label: chosen ? `Other ${population.name}` : "Estimate for one country", color, shape: "dot" },
    ...(intervalName ? [{ label: intervalName, color: CHART_INTERVAL, shape: "tick" as const }] : []),
  ];
  return (
    <ChartFigure
      {...text}
      legend={<Legend items={legend} />}
      notes={figureNotes(
        notes,
        `${values.length} of ${population.count} ${population.name} have a value${missing > 0 ? `; ${missing} ${missing === 1 ? "has" : "have"} none` : ""}.`,
      )}
      table={
        table ?? {
          columns: [{ label: "Country" }, { label: measure, numeric: true }, ...(intervalName ? [{ label: intervalName, numeric: true }] : [])],
          rows: [...sorted].reverse().map(({ key, name, value, interval }) => ({
            id: key,
            cells: [name, print(value), ...(intervalName ? [interval ? intervalText(interval, format) : "None held"] : [])],
          })),
        }
      }
      marks={readings.map(({ key, name, value, interval }) => ({
        id: key,
        title: name,
        rows: [{ label: measure, value: print(value) }, ...(intervalName ? [{ label: intervalName, value: interval ? intervalText(interval, format) : "None held" }] : [])],
      }))}
      startAt={selected}
    >
      <Plot
        height={height}
        y={{ scale: shifted }}
        labels={(["wide", "narrow"] as const).map((layout) => (
          <span key={layout} className="chart-layer" data-layouts={layout === "wide" ? "wide roomy" : "narrow"}>
            {names[layout].labels.map(({ key, at, dx, align, line, label, strong }) => (
              <PlotLabel key={key} x={at} y={units((names[layout].lines - 1 - line) * LINE + LINE / 2)} dx={dx} align={align}>
                {strong ? <strong>{label}</strong> : label}
              </PlotLabel>
            ))}
          </span>
        ))}
      >
        {chosen?.interval ? (
          <rect className="chart-curve__band" x="0" width="100%" y={`${Math.min(down(chosen.interval.low), down(chosen.interval.high))}%`} height={`${round2(Math.abs(down(chosen.interval.low) - down(chosen.interval.high)))}%`} data-enter="fade" style={{ "--at": 1 } as CSSProperties} />
        ) : null}
        <svg className="chart-stretch" viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%">
          <path className="chart-curve__intervals" d={context.map(({ index, interval }) => (interval ? `M${x(index)} ${down(interval.low)}V${down(interval.high)}` : "")).join("")} data-enter="sweep" />
          <path className="chart-curve__estimates" d={context.map(({ index, value }) => `M${x(index)} ${down(value)}h.01`).join("")} stroke={color} data-enter="sweep" />
        </svg>
        {(["wide", "narrow"] as const).map((layout) => (
          <g key={layout} className="chart-layer" data-layouts={layout === "wide" ? "wide roomy" : "narrow"}>
            {names[layout].labels.map((label) => <Pointer key={label.key} label={label} lines={names[layout].lines} to={down(sorted[indexOf.get(label.key) as number].value)} units={units} here={label.key === chosen?.key} />)}
          </g>
        ))}
        {readable === "all" ? sorted.map(({ key }, index) => <PlotAnchor key={key} x={x(index)} mark={key} />) : null}
        {chosen ? (
          <>
            {chosen.interval ? <line className="chart-curve__here" x1={`${x(chosenAt)}%`} x2={`${x(chosenAt)}%`} y1={`${down(chosen.interval.low)}%`} y2={`${down(chosen.interval.high)}%`} data-enter="fade" style={{ "--at": 1 } as CSSProperties} /> : null}
            <PlotDot x={x(chosenAt)} y={down(chosen.value)} r={6} color={CHART_SELECTED} mark={chosen.key} at={1} />
          </>
        ) : null}
      </Plot>
    </ChartFigure>
  );
}

function Pointer({ label: { at, line }, lines, to, units, here }: { label: StackedLabel; lines: number; to: number; units: (pixels: number) => number; here: boolean }) {
  return <line className={here ? "chart-pointer chart-pointer--here" : "chart-pointer"} x1={`${at}%`} x2={`${at}%`} y1={`${units((lines - line) * LINE)}%`} y2={`${to}%`} />;
}
