import type { CSSProperties, ReactNode } from "react";

import { ChartFigure, Legend, Plot, PlotDot, PlotLabel, type ChartMark, type ChartMarkRow, type FigureText } from "@/components/charts";
import {
  CHART_DIVERGING,
  CHART_INTERVAL,
  CHART_NEUTRAL,
  CHART_SELECTED,
  CHART_SEQUENTIAL,
  CHART_TEXT,
  divergingReach,
  formatChartValue,
  joinWords,
  LAYOUT_WIDTH,
  linearScale,
  rampPaint,
  round2,
  stackLabels,
  type ValueFormat,
  type ValueLabel,
} from "@/lib/charts";
import { figureNotes, intervalText } from "./figure";
import { extremeText, summarize, type CountryValue } from "./summary";

export interface Strip {
  id: string;
  /** The measure, with its unit in words: "Life expectancy at birth, years". */
  label: string;
  /** The caller's `<SourceMark>`, set after the measure. */
  provenance?: ReactNode;
  values: readonly CountryValue[];
  format?: ValueFormat;
  /**
   * A publisher's full range. Left out, a percentage runs from 0 to 100, and any
   * other measure from its lowest value to its highest, both printed.
   */
  domain?: readonly [number, number];
  /** Values above this stand at the end of the strip, and the figure names each of them: one hyperinflation would press all others against the start. */
  drawTo?: number;
  /** The range the publisher gives around the figure of the selected country. */
  interval?: { low: number; high: number };
  /** The year of the selected country's figure, where it is not the one the others are of. */
  when?: string;
}

export interface StripDistributionProps extends FigureText {
  /** The country the figure is about. */
  selected: { key: string; name: string };
  strips: readonly Strip[];
  /** Everyone who could have a value, such as 194 sovereign states. */
  population: { count: number; name: string };
}

/** The figure of the selected country with what belongs to it: "0.95 (0.70 to 1.20)", "2.0% in 2022". */
const ownText = (value: number, { format, interval, when }: Strip) => `${formatChartValue(value, format)}${interval ? ` (${intervalText(interval, format)})` : ""}${when ? ` in ${when}` : ""}`;
const beyondOf = ({ values, drawTo = Infinity }: Strip) => values.filter(({ value }) => value > drawTo).sort((a, b) => b.value - a.value);
/** A percentage rate that falls below zero (such as GDP growth or inflation) takes the diverging ramp and a zero mark. */
const crossesZero = ({ values, format, domain }: Strip) => format?.unit === "%" && Math.min(...(domain ?? []), ...values.map(({ value }) => value)) < 0;

const LINE = CHART_TEXT.line;
/** `--strip-top` and `--strip-height` in distribution.css are the same two. */
const TICKS = { top: LINE + 5, height: 22 };
/** As `--strip-reach`: how far the chosen tick, the range, and zero stand out. */
const REACH = 4;
const BELOW = TICKS.top + TICKS.height + 6;

/**
 * Where one country falls among all the others, on several measures at once.
 * Each strip is one measure on its own scale and every tick is one country.
 */
export function StripDistribution({ selected, strips, population, notes, ...text }: StripDistributionProps) {
  for (const { label, values } of strips) {
    if (values.length > population.count) throw new RangeError(`${label}: ${values.length} values for ${population.count} ${population.name}`);
  }
  const readings = new Map<string, ChartMark & { rows: ChartMarkRow[] }>();
  const note = (key: string, title: string, row: ChartMarkRow) => {
    const mark = readings.get(key) ?? { id: key, title, rows: [] };
    mark.rows.push(row);
    readings.set(key, mark);
  };
  for (const strip of strips) {
    const { label, values, format } = strip;
    // Along the first strip that has the country, so that the reading moves across the drawing and does not jump.
    for (const { key, name, value } of [...values].sort((a, b) => a.value - b.value)) note(key, name, { label, value: key === selected.key ? ownText(value, strip) : formatChartValue(value, format) });
  }
  const marks = [...readings.values()];
  const lacking = strips.filter(({ values }) => !values.some(({ key }) => key === selected.key));
  return (
    <ChartFigure
      {...text}
      legend={
        <Legend
          items={[
            { label: selected.name, color: CHART_SELECTED, shape: "line" },
            { rampFrom: "Lower", label: `Higher (${population.name})`, ramp: strips.every(crossesZero) ? CHART_DIVERGING : CHART_SEQUENTIAL },
            { label: "Median, calculated by Civica", color: CHART_NEUTRAL, shape: "ring" },
            ...(strips.some(({ interval }) => interval) ? [{ label: "Publisher’s range", color: CHART_INTERVAL, shape: "interval" as const }] : []),
            ...(strips.some(crossesZero) ? [{ label: "Zero", color: "var(--ink-1)", shape: "line" as const }] : []),
          ]}
        />
      }
      notes={figureNotes(
        notes,
        ...strips.map((strip) => {
          const beyond = beyondOf(strip);
          return beyond.length > 0 && `${strip.label}. Past the end of the line, above ${formatChartValue(strip.drawTo as number, strip.format)}: ${joinWords(beyond.map(({ name, value }) => `${name} ${formatChartValue(value, strip.format)}`))}.`;
        }),
        lacking.length > 0 && `${selected.name} has no value for: ${lacking.map(({ label }) => label).join("; ")}.`,
      )}
      table={{
        columns: [{ label: "Country" }, ...strips.map(({ label }) => ({ label, numeric: true }))],
        rows: marks.map(({ id, title }) => ({
          id,
          cells: [
            title,
            ...strips.map((strip) => {
              const held = strip.values.find(({ key }) => key === id);
              return held ? (id === selected.key ? ownText(held.value, strip) : formatChartValue(held.value, strip.format)) : "No value";
            }),
          ],
        })),
      }}
      marks={marks}
      startAt={selected.key}
    >
      <div className="chart-strips">
        {strips.map((strip) => <StripPlot key={strip.id} strip={strip} selected={selected.key} population={population} />)}
      </div>
    </ChartFigure>
  );
}

function StripPlot({ strip, selected, population }: { strip: Strip; selected: string; population: { count: number; name: string } }) {
  const { label, provenance, values, format, domain, drawTo = Infinity, interval } = strip;
  const summary = summarize(values);
  const print = (value: number) => formatChartValue(value, format);
  const heading = (facts: string): ReactNode => (
    <span className="chart-strips__head">
      <span>{label}{provenance}</span>
      <span>{facts}</span>
    </span>
  );
  const count = `${values.length} of ${population.count} ${population.name}`;
  if (!summary) return <div className="chart-plot__title">{heading(count)}</div>;

  const { sorted, median, lowest, highest } = summary;
  const [least, most] = [lowest[0].value, highest[0].value];
  const [from, to] = domain ?? (format?.unit === "%" && least >= 0 && most <= 100 ? [0, 100] : [least, most]);
  // One value for everyone still needs a line to sit on, and a value past the nominal range widens it.
  const beyond = beyondOf(strip);
  const end = beyond.length > 0 ? drawTo : Math.max(to, most, interval?.high ?? most);
  const start = Math.min(from, least, interval?.low ?? least);
  const scale = linearScale({ domain: start === end ? [start - 1, end + 1] : [start, end] });
  const x = (value: number) => (value > drawTo ? 100 : scale(value));
  const middleAt = x(median);
  const chosen = sorted.find(({ key }) => key === selected);
  const ends = highest[0].value === lowest[0].value ? [lowest] : [lowest, highest];
  const extremes: ValueLabel[] = ends
    // The selected country is already named over its tick.
    .filter((at) => at.length > 1 || at[0].key !== selected)
    .map((at) => ({ key: at[0].key, at: x(at[0].value), label: `${extremeText(at, print)}${at[0].value > drawTo ? `, ${beyond.length > at.length ? `and ${beyond.length - at.length} more ` : ""}above ${print(drawTo)}` : ""}` }));
  const below = stackLabels(extremes, LAYOUT_WIDTH.narrow);
  const above = stackLabels(
    chosen ? [{ key: chosen.key, at: x(chosen.value), label: `${chosen.name} ${ownText(chosen.value, strip)}${chosen.value > drawTo ? `, above ${print(drawTo)}` : ""}`, strong: true }] : [],
    LAYOUT_WIDTH.narrow,
  );
  const height = BELOW + below.lines * LINE;
  const y = (pixels: number) => round2((pixels / height) * 100);
  const middle = y(TICKS.top + TICKS.height / 2);
  const diverging = crossesZero(strip);
  const rampDomain: readonly [number, number] = [start, end];
  const rampReach = diverging ? divergingReach(sorted.map(({ value }) => value), rampDomain, 0) : undefined;
  // Hundreds of these stand on one page, so a tick carries only what is its own: distribution.css has its height and width.
  const tick = ({ key, value }: CountryValue, i: number) => {
    const paint = key === selected ? null : rampPaint(Math.min(value, drawTo), { ramp: diverging ? "diverging" : "sequential", domain: rampDomain, center: 0, reach: rampReach });
    const style: Record<string, string | number> = {
      "--at": key === selected ? 1 : round2(Math.abs(x(value) - middleAt) / 100),
    };
    if (paint && "segment" in paint) {
      if (paint.weight !== undefined) style["--p"] = `${paint.weight}%`;
    } else if (paint) {
      style["--chart-mark"] = paint.color;
    }
    return (
      <rect
        key={i}
        x={`${x(value)}%`}
        data-mark={key}
        data-enter="fade"
        data-s={paint && "segment" in paint ? paint.segment : undefined}
        style={style as CSSProperties}
      />
    );
  };
  return (
    <Plot
      title={heading(`${count}, median ${print(median)}`)}
      height={height}
      labels={
        <>
          {above.labels.map(({ key, at, dx, align, label: words }) => (
            <PlotLabel key={key} x={at} y={y(LINE / 2)} dx={dx} align={align}><strong>{words}</strong></PlotLabel>
          ))}
          {below.labels.map(({ key, at, dx, align, line, label: words }) => (
            <PlotLabel key={key} x={at} y={y(BELOW + LINE * (line + 0.5))} dx={dx} align={align} soft>{words}</PlotLabel>
          ))}
        </>
      }
    >
      {interval && chosen ? <rect className="chart-strips__range" x={`${x(interval.low)}%`} width={`${round2(x(interval.high) - x(interval.low))}%`} data-enter="fade" /> : null}
      <line className="chart-strips__line" x1="0" x2="100%" y1={`${middle}%`} y2={`${middle}%`} />
      {crossesZero(strip) ? <line className="chart-strips__zero" x1={`${x(0)}%`} x2={`${x(0)}%`} y1={`${y(TICKS.top - REACH)}%`} y2={`${y(TICKS.top + TICKS.height + REACH)}%`} /> : null}
      <g className="chart-strips__ticks">{sorted.filter((item) => item !== chosen).map(tick)}</g>
      <PlotDot x={middleAt} y={middle} r={4} hollow />
      {chosen ? <g className="chart-strips__ticks" data-selected="">{tick(chosen, 0)}</g> : null}
    </Plot>
  );
}
