import type { CSSProperties, ReactNode } from "react";

import { ChartFigure, Legend, Plot, PlotDot, PlotLabel, type ChartMark, type ChartMarkRow, type FigureText } from "@/components/charts";
import {
  CHART_CONTEXT,
  CHART_NEUTRAL,
  CHART_SELECTED,
  CHART_TEXT,
  formatChartValue,
  LAYOUT_WIDTH,
  linearScale,
  round2,
  stackLabels,
  type ValueFormat,
  type ValueLabel,
} from "@/lib/charts";
import { figureNotes } from "./figure";
import { extremeText, summarize, type CountryValue } from "./summary";

export interface Strip {
  id: string;
  /** The measure, with its unit in words: "Life expectancy at birth, years". */
  label: string;
  values: readonly CountryValue[];
  format?: ValueFormat;
  /**
   * A publisher's full range. Left out, a percentage runs from 0 to 100, and any
   * other measure from its lowest value to its highest, both printed.
   */
  domain?: readonly [number, number];
}

export interface StripDistributionProps extends FigureText {
  /** The country the figure is about. */
  selected: { key: string; name: string };
  strips: readonly Strip[];
  /** Everyone who could have a value, such as 194 sovereign states. */
  population: { count: number; name: string };
}

const LINE = CHART_TEXT.line;
/** `--strip-top` and `--strip-height` in distribution.css are the same two. */
const TICKS = { top: LINE + 5, height: 22 };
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
  for (const { label, values, format } of strips) {
    // Along the first strip that has the country, so that the reading moves across the drawing and does not jump.
    for (const { key, name, value } of [...values].sort((a, b) => a.value - b.value)) note(key, name, { label, value: formatChartValue(value, format) });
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
            { label: `Other ${population.name}`, color: CHART_CONTEXT, shape: "line" },
            { label: "Median, calculated by Civica", color: CHART_NEUTRAL, shape: "ring" },
          ]}
        />
      }
      notes={figureNotes(notes, lacking.length > 0 && `${selected.name} has no value for: ${lacking.map(({ label }) => label).join("; ")}.`)}
      table={{
        columns: [{ label: "Country" }, ...strips.map(({ label }) => ({ label, numeric: true }))],
        rows: marks.map(({ id, title }) => ({
          id,
          cells: [
            title,
            ...strips.map(({ values, format }) => {
              const held = values.find(({ key }) => key === id);
              return held ? formatChartValue(held.value, format) : "No value";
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

function StripPlot({ strip: { label, values, format, domain }, selected, population }: { strip: Strip; selected: string; population: { count: number; name: string } }) {
  const summary = summarize(values);
  const print = (value: number) => formatChartValue(value, format);
  const heading = (facts: string): ReactNode => (
    <span className="chart-strips__head">
      <span>{label}</span>
      <span>{facts}</span>
    </span>
  );
  const count = `${values.length} of ${population.count} ${population.name}`;
  if (!summary) return <div className="chart-plot__title">{heading(count)}</div>;

  const { sorted, median, lowest, highest } = summary;
  const [least, most] = [lowest[0].value, highest[0].value];
  const [from, to] = domain ?? (format?.unit === "%" && least >= 0 && most <= 100 ? [0, 100] : [least, most]);
  // One value for everyone still needs a line to sit on, and a value past the nominal range widens it.
  const x = linearScale({ domain: from === to ? [from - 1, to + 1] : [Math.min(from, least), Math.max(to, most)] });
  const middleAt = x(median);
  const chosen = sorted.find(({ key }) => key === selected);
  const ends = highest[0].value === lowest[0].value ? [lowest] : [lowest, highest];
  const extremes: ValueLabel[] = ends
    // The selected country is already named over its tick.
    .filter((at) => at.length > 1 || at[0].key !== selected)
    .map((at) => ({ key: at[0].key, at: x(at[0].value), label: extremeText(at, print) }));
  const below = stackLabels(extremes, LAYOUT_WIDTH.narrow);
  const above = stackLabels(
    chosen ? [{ key: chosen.key, at: x(chosen.value), label: `${chosen.name} ${print(chosen.value)}`, strong: true }] : [],
    LAYOUT_WIDTH.narrow,
  );
  const height = BELOW + below.lines * LINE;
  const y = (pixels: number) => round2((pixels / height) * 100);
  const middle = y(TICKS.top + TICKS.height / 2);
  // Hundreds of these stand on one page, so a tick carries only what is its own: distribution.css has its height and width.
  const tick = ({ key, value }: CountryValue, i: number) => (
    <rect key={i} x={`${x(value)}%`} data-mark={key} data-enter="fade" style={{ "--at": key === selected ? 1 : round2(Math.abs(x(value) - middleAt) / 100) } as CSSProperties} />
  );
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
      <line className="chart-strips__line" x1="0" x2="100%" y1={`${middle}%`} y2={`${middle}%`} />
      <g className="chart-strips__ticks">{sorted.filter((item) => item !== chosen).map(tick)}</g>
      <PlotDot x={middleAt} y={middle} r={4} hollow />
      {chosen ? <g className="chart-strips__ticks" data-selected="">{tick(chosen, 0)}</g> : null}
    </Plot>
  );
}
