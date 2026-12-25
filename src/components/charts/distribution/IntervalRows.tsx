import type { ReactNode } from "react";

import { ChartFigure, Legend, PlotBar, PlotDot, RowPlot, type LegendItem } from "@/components/charts";
import { CHART_INTERVAL, CHART_NEUTRAL, CHART_SELECTED, formatChartValue, type LinearScale, type ValueFormat } from "@/lib/charts";
import { figureNotes, intervalText, nameCell, nativeScale, tickFormat, type FigureText, type NativeScale } from "./figure";

/** One publisher's estimate for one country. */
export interface Estimate {
  /** The country. The same id in several measures is read as one thing. */
  id: string;
  label: string;
  href?: string;
  /** Null when the publisher has no value; say why in `absence`. */
  value: number | null;
  /** The interval as published. Leave it out when there is none. */
  interval?: { low: number; high: number };
  absence?: string;
}

const NO_VALUE = "No value";
const NO_INTERVAL = "Not published";

const spanOf = (estimates: readonly Estimate[]) =>
  estimates.flatMap(({ value, interval }) => [...(value === null ? [] : [value]), ...(interval ? [interval.low, interval.high] : [])]);

function EstimateMarks({ estimate: { value, interval }, scale, selected }: { estimate: Estimate; scale: LinearScale; selected: boolean }) {
  if (value === null) return null;
  return (
    <>
      {interval ? <PlotBar x0={scale(interval.low)} x1={scale(interval.high)} thickness={10} color={CHART_INTERVAL} /> : null}
      <PlotDot x={scale(value)} color={selected ? CHART_SELECTED : CHART_NEUTRAL} />
    </>
  );
}

const valueText = ({ value }: Estimate, format?: ValueFormat) => (value === null ? NO_VALUE : formatChartValue(value, format));

function intervalWords({ value, interval }: Estimate, format?: ValueFormat) {
  return value === null ? "" : interval ? intervalText(interval, format) : NO_INTERVAL;
}

function estimateKey(estimates: readonly Estimate[], intervalName: string): ReactNode {
  if (!estimates.some(({ interval }) => interval)) return undefined;
  const items: LegendItem[] = [
    { label: "Estimate", color: CHART_NEUTRAL, shape: "dot" },
    { label: intervalName, color: CHART_INTERVAL, shape: "interval" },
  ];
  return <Legend items={items} />;
}

/** "Chile: the publisher has no value." once per reason. */
function absences(estimates: readonly Estimate[]): string | undefined {
  const reasons = new Map<string, Set<string>>();
  for (const { value, label, absence = "no value on record" } of estimates) {
    if (value === null) reasons.set(absence, (reasons.get(absence) ?? new Set()).add(label));
  }
  return [...reasons].map(([reason, names]) => `${[...names].join(", ")}: ${reason}.`).join(" ") || undefined;
}

export interface IntervalRowsProps extends FigureText {
  /** What the estimate measures, with its unit. Heads the shared axis. */
  measure: string;
  scale: NativeScale;
  /** As the publisher calls it, such as "90% interval". */
  intervalName: string;
  /** In display order. */
  rows: readonly Estimate[];
  /** Id of the country the figure is about. */
  selected?: string;
}

/** One publisher's estimates for many countries, on one shared native scale. */
export function IntervalRows({ measure, scale: native, intervalName, rows, selected, notes, ...text }: IntervalRowsProps) {
  const { format } = native;
  const scale = nativeScale(native, spanOf(rows));
  return (
    <ChartFigure
      {...text}
      legend={estimateKey(rows, intervalName)}
      notes={figureNotes(notes, absences(rows))}
      table={{
        columns: [{ label: "Country" }, { label: "Estimate", numeric: true }, { label: intervalName, numeric: true }],
        rows: rows.map((row) => ({ id: row.id, cells: [nameCell(row), valueText(row, format), intervalWords(row, format)] })),
      }}
      marks={rows.map((row) => ({
        id: row.id,
        title: row.label,
        rows:
          row.value === null
            ? [{ label: "Estimate", value: NO_VALUE }]
            : [{ label: "Estimate", value: valueText(row, format) }, { label: intervalName, value: intervalWords(row, format) }],
        note: row.value === null ? row.absence : undefined,
      }))}
    >
      <RowPlot
        x={{ scale, title: measure }}
        rows={rows.map((row) => ({
          id: row.id,
          label: row.label,
          value: valueText(row, format),
          selected: row.id === selected,
          marks: <EstimateMarks estimate={row} scale={scale} selected={row.id === selected} />,
        }))}
      />
    </ChartFigure>
  );
}

/** One publisher's measure, with its estimate for each country in question. */
export interface Measure {
  id: string;
  label: string;
  /** Publisher and year, such as "World Bank, 2024". */
  publisher: string;
  scale: NativeScale;
  estimates: readonly Estimate[];
}

export interface MeasureRowsProps extends FigureText {
  measures: readonly Measure[];
  /** Covers every publisher's own, such as "Publisher’s interval". */
  intervalName: string;
}

const endLabel = (number: string, meaning?: string) => (meaning ? `${number}, ${meaning}` : number);

/**
 * Many publishers, each on its own scale. The strips share a width and nothing
 * else: there is no common axis, the ends of every scale are printed, and a
 * measure where the low number is the favourable one runs that way.
 *
 * One country gives one strip per measure; two or more give one small panel
 * per measure, so that countries are compared inside a publisher's scale only.
 */
export function MeasureRows({ measures, intervalName, notes, ...text }: MeasureRowsProps) {
  const all = measures.flatMap(({ estimates }) => estimates);
  const countries = [...new Map(all.map((estimate) => [estimate.id, estimate])).values()];
  const single = countries.length === 1;
  const missing = measures.map(({ label, estimates }) => {
    const reason = absences(estimates);
    return reason && (single ? `${label}: ${estimates[0].absence ?? "no value on record"}.` : `${label}. ${reason}`);
  });
  return (
    <ChartFigure
      {...text}
      legend={estimateKey(all, intervalName)}
      notes={figureNotes(notes, missing.filter(Boolean).join(" "))}
      table={{
        columns: [
          { label: "Measure" },
          { label: "Publisher" },
          ...(single ? [] : [{ label: "Country" }]),
          { label: "Estimate", numeric: true },
          { label: intervalName, numeric: true },
          { label: "Scale" },
        ],
        rows: measures.flatMap(({ id, label, publisher, scale, estimates }) =>
          estimates.map((estimate) => ({
            id: `${id} ${estimate.id}`,
            cells: [
              label,
              publisher,
              ...(single ? [] : [nameCell(estimate)]),
              valueText(estimate, scale.format),
              intervalWords(estimate, scale.format),
              `${endLabel(formatChartValue(scale.low, tickFormat(scale.format)), scale.lowMeans)}, to ${endLabel(formatChartValue(scale.high, tickFormat(scale.format)), scale.highMeans)}`,
            ],
          })),
        ),
      }}
      marks={
        single
          ? measures.map(({ id, label, publisher, scale, estimates: [estimate] }) => ({
              id,
              title: label,
              rows: [
                { label: "Estimate", value: valueText(estimate, scale.format) },
                ...(estimate.value === null ? [] : [{ label: intervalName, value: intervalWords(estimate, scale.format) }]),
              ],
              note: publisher,
            }))
          : countries.map(({ id, label }) => ({
              id,
              title: label,
              rows: measures.flatMap((measure) => {
                const estimate = measure.estimates.find((candidate) => candidate.id === id);
                return estimate ? [{ label: measure.label, value: valueText(estimate, measure.scale.format) }] : [];
              }),
              note: "Each value is on its own publisher’s scale.",
            }))
      }
    >
      {single ? (
        <RowPlot
          rows={measures.map(({ id, label, publisher, scale: native, estimates: [estimate] }) => {
            const scale = nativeScale(native, spanOf([estimate]));
            const [low, high] = scale.domain.map((end) => formatChartValue(end, tickFormat(native.format)));
            return {
              id,
              label: <TwoLines first={label} second={publisher} />,
              value: <TwoLines first={valueText(estimate, native.format)} second={estimate.value === null ? undefined : estimate.interval ? intervalWords(estimate, native.format) : "no interval"} />,
              ends: { low: endLabel(low, native.lowMeans), high: endLabel(high, native.highMeans) },
              marks: <EstimateMarks estimate={estimate} scale={scale} selected={false} />,
            };
          })}
        />
      ) : (
        <div className="chart-panels">
          {measures.map(({ id, label, publisher, scale: native, estimates }) => {
            const scale = nativeScale(native, spanOf(estimates));
            return (
              <div key={id}>
                <div className="chart-plot__title"><TwoLines first={label} second={publisher} /></div>
                <RowPlot
                  x={{ scale, title: native.lowMeans && native.highMeans ? `From ${native.lowMeans} to ${native.highMeans}` : undefined }}
                  rows={estimates.map((estimate) => ({
                    id: estimate.id,
                    label: estimate.label,
                    value: valueText(estimate, native.format),
                    marks: <EstimateMarks estimate={estimate} scale={scale} selected={false} />,
                  }))}
                />
              </div>
            );
          })}
        </div>
      )}
    </ChartFigure>
  );
}

function TwoLines({ first, second }: { first: string; second?: string }) {
  return (
    <span className="chart-two-lines">
      <span>{first}</span>
      {second ? <span>{second}</span> : null}
    </span>
  );
}
