import type { ReactNode } from "react";

import { ChartFigure, Legend, Plot, PlotDot, PlotLabel, type ChartMark, type ChartMarkRow } from "@/components/charts";
import { CHART_CONTEXT, CHART_NEUTRAL, CHART_SELECTED, formatChartValue, LAYOUT_WIDTH, linearScale, round2, type ValueFormat } from "@/lib/charts";
import { figureNotes, type FigureText } from "./figure";
import { LINE, stackLabels, type ValueLabel } from "./spread";
import { extremeText, summarize, type CountryValue } from "./summary";

export interface Strip {
  id: string;
  /** The measure, with its unit in words: "Life expectancy at birth, years". */
  label: string;
  values: readonly CountryValue[];
  format?: ValueFormat;
  /** A publisher's full range. Left out, the strip runs from the lowest value to the highest, and both are printed. */
  domain?: readonly [number, number];
}

export interface StripDistributionProps extends FigureText {
  /** The country the figure is about. */
  selected: { key: string; name: string };
  strips: readonly Strip[];
  /** Everyone who could have a value, such as 194 sovereign states. */
  population: { count: number; name: string };
}

const TICKS = { top: LINE + 5, height: 22 };
const BELOW = TICKS.top + TICKS.height + 6;

/**
 * Where one country falls among all the others, on several measures at once.
 * Each strip is one measure on its own scale and every tick is one country.
 */
export function StripDistribution({ selected, strips, population, notes, ...text }: StripDistributionProps) {
  const readings = new Map<string, ChartMark & { rows: ChartMarkRow[] }>();
  const note = (key: string, title: string, row: ChartMarkRow) => {
    const mark = readings.get(key) ?? { id: key, title, rows: [] };
    mark.rows.push(row);
    readings.set(key, mark);
  };
  for (const { label, values, format } of strips) {
    for (const { key, name, value } of values) note(key, name, { label, value: formatChartValue(value, format) });
  }
  const first = readings.get(selected.key);
  const marks = [...(first ? [first] : []), ...[...readings.values()].filter((mark) => mark !== first).sort((a, b) => (a.title < b.title ? -1 : 1))];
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
  const [low, high] = domain ?? [lowest[0].value, highest[0].value];
  // One value for everyone still needs a line to sit on.
  const x = linearScale({ domain: low === high ? [low - 1, high + 1] : [low, high] });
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
  const tick = ({ key, value }: CountryValue, reach: number, look: string) => (
    <line key={key} className={look} x1={`${x(value)}%`} x2={`${x(value)}%`} y1={`${y(TICKS.top - reach)}%`} y2={`${y(TICKS.top + TICKS.height)}%`} data-mark={key} />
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
      {sorted.filter((item) => item !== chosen).map((item) => tick(item, 0, "chart-strips__tick"))}
      <PlotDot x={x(median)} y={middle} r={4} hollow />
      {chosen ? tick(chosen, 4, "chart-strips__tick chart-strips__tick--selected") : null}
    </Plot>
  );
}
