import type { ReactNode } from "react";

import { ChartFigure, Legend, PlotBar, PlotDot, RowPlot, type LegendItem, type FigureText } from "@/components/charts";
import { CHART_INTERVAL, CHART_AMOUNT, CHART_CONTEXT, CHART_SELECTED, formatChartValue, joinWords, publisherColor, type LinearScale, type ValueFormat } from "@/lib/charts";
import { figureNotes, intervalText, nameCell, nativeScale, tickFormat, type NativeScale } from "./figure";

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
  /** Keeps a compared country's colour in every figure of a page. Default: the publisher's. */
  color?: string;
}

const NO_VALUE = "No value";
/** What Civica holds. A publisher may have an interval that Civica does not. */
const NO_INTERVAL = "None held";

const spanOf = (estimates: readonly Estimate[]) =>
  estimates.flatMap(({ value, interval }) => [...(value === null ? [] : [value]), ...(interval ? [interval.low, interval.high] : [])]);

function EstimateMarks({ estimate: { value, interval }, scale, color }: { estimate: Estimate; scale: LinearScale; color: string }) {
  if (value === null) return null;
  return (
    <>
      {interval ? <PlotBar x0={scale(interval.low)} x1={scale(interval.high)} thickness={10} color={CHART_INTERVAL} /> : null}
      <PlotDot x={scale(value)} r={color === CHART_SELECTED ? 6 : 5} color={color} />
    </>
  );
}

/** Each publisher in its own colour, as on every page. */
const colorOf = (publisher: string) => {
  const own = publisherColor(publisher);
  return own === CHART_CONTEXT ? CHART_AMOUNT : own;
};

const valueText = ({ value }: Estimate, format?: ValueFormat) => (value === null ? NO_VALUE : formatChartValue(value, format));

function intervalWords({ value, interval }: Estimate, format?: ValueFormat) {
  return value === null ? "" : interval ? intervalText(interval, format) : NO_INTERVAL;
}

function estimateKey(estimates: readonly Estimate[], intervalName: string): ReactNode {
  if (!estimates.some(({ interval }) => interval)) return undefined;
  const own = new Map(estimates.flatMap(({ label, color }) => (color ? [[label, color] as const] : [])));
  const items: LegendItem[] = [
    ...(own.size > 0 ? [...own].map(([label, color]) => ({ label, color, shape: "dot" as const })) : [{ label: "Estimate", color: CHART_AMOUNT, shape: "dot" as const }]),
    { label: intervalName, color: CHART_INTERVAL, shape: "interval" },
  ];
  return <Legend items={items} />;
}

/** "Chile, Peru: the publisher has no value." once per reason. */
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
      startAt={selected}
    >
      <RowPlot
        x={{ scale, title: measure }}
        rows={rows.map((row) => ({
          id: row.id,
          label: row.label,
          value: valueText(row, format),
          selected: row.id === selected,
          marks: <EstimateMarks estimate={row} scale={scale} color={row.id === selected ? CHART_SELECTED : CHART_AMOUNT} />,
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
  /** The caller's `<SourceDot>` or `<ValueOriginNote>`, set beside the publisher. */
  provenance?: ReactNode;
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
  if (all.every(({ value }) => value === null)) {
    const reasons = new Set(all.flatMap(({ absence }) => absence ?? []));
    return <ChartFigure {...text} notes={notes} absence={{ status: "missing", reason: reasons.size > 0 ? `${joinWords([...reasons])}.` : "Civica holds no value for these measures." }} />;
  }
  const countries = [...new Map(all.map((estimate) => [estimate.id, estimate])).values()];
  const single = countries.length === 1;
  /** One country may be missing from a publisher altogether: that is a row without a value, too. */
  const only = countries[0];
  const own = (estimates: readonly Estimate[]): Estimate => estimates.find(({ id }) => id === only.id) ?? { ...only, value: null, interval: undefined, absence: undefined };
  const rows = measures.map((measure) => ({ ...measure, estimate: own(measure.estimates) }));
  const missing = rows.map(({ label, estimate, estimates }) => {
    if (single) return estimate.value === null ? `${label}: ${estimate.absence ?? "no value on record"}.` : undefined;
    const reason = estimates.length === 0 ? "No country has a value on record." : absences(estimates);
    return reason && `${label}. ${reason}`;
  });
  // In a figure without a single interval, saying so on every line would only be noise.
  const bounded = all.some(({ interval }) => interval);
  const nameOf = ({ id, label, publisher }: Measure) => (measures.some((other) => other.id !== id && other.label === label) ? `${label}, ${publisher}` : label);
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
          ...(bounded ? [{ label: intervalName, numeric: true }] : []),
          { label: "Scale" },
        ],
        rows: rows.flatMap(({ id, label, publisher, scale, estimate: mine, estimates }) =>
          (single ? [mine] : estimates).map((estimate) => ({
            id: `${id} ${estimate.id}`,
            cells: [
              label,
              publisher,
              ...(single ? [] : [nameCell(estimate)]),
              valueText(estimate, scale.format),
              ...(bounded ? [intervalWords(estimate, scale.format)] : []),
              `${endLabel(formatChartValue(scale.low, tickFormat(scale.format)), scale.lowMeans)}, to ${endLabel(formatChartValue(scale.high, tickFormat(scale.format)), scale.highMeans)}`,
            ],
          })),
        ),
      }}
      marks={
        single
          ? rows.map(({ id, label, publisher, scale, estimate }) => ({
              id,
              title: label,
              rows: [
                { label: "Estimate", value: valueText(estimate, scale.format) },
                ...(estimate.value === null || !bounded ? [] : [{ label: intervalName, value: intervalWords(estimate, scale.format) }]),
              ],
              note: publisher,
            }))
          : countries.map(({ id, label }) => ({
              id,
              title: label,
              rows: measures.flatMap((measure) => {
                const estimate = measure.estimates.find((candidate) => candidate.id === id);
                return estimate ? [{ label: nameOf(measure), value: valueText(estimate, measure.scale.format) }] : [];
              }),
              note: "Each value is on its own publisher’s scale.",
            }))
      }
    >
      {single ? (
        <RowPlot
          rows={rows.map(({ id, label, publisher, provenance, scale: native, estimate }) => {
            const scale = nativeScale(native, spanOf([estimate]));
            const [low, high] = scale.domain.map((end) => formatChartValue(end, tickFormat(native.format)));
            return {
              id,
              label: <TwoLines first={label} second={<>{publisher} {provenance}</>} />,
              value: <TwoLines first={valueText(estimate, native.format)} second={estimate.value === null || !bounded ? undefined : estimate.interval ? intervalWords(estimate, native.format) : "no interval held"} />,
              ends: { low: endLabel(low, native.lowMeans), high: endLabel(high, native.highMeans) },
              marks: <EstimateMarks estimate={estimate} scale={scale} color={colorOf(publisher)} />,
            };
          })}
        />
      ) : (
        <div className="chart-panels" data-columns="">
          {measures.map(({ id, label, publisher, provenance, scale: native, estimates }) => {
            const scale = nativeScale(native, spanOf(estimates));
            return (
              <div key={id}>
                <div className="chart-plot__title"><TwoLines first={label} second={<>{publisher} {provenance}</>} /></div>
                {estimates.length === 0 ? <p className="chart-panels__empty">No value on record.</p> : <RowPlot
                  x={{ scale, title: native.lowMeans && native.highMeans ? `From ${native.lowMeans} to ${native.highMeans}` : undefined }}
                  rows={estimates.map((estimate) => ({
                    id: estimate.id,
                    label: estimate.label,
                    value: valueText(estimate, native.format),
                    marks: <EstimateMarks estimate={estimate} scale={scale} color={estimate.color ?? colorOf(publisher)} />,
                  }))}
                />}
              </div>
            );
          })}
        </div>
      )}
    </ChartFigure>
  );
}

function TwoLines({ first, second }: { first: ReactNode; second?: ReactNode }) {
  return (
    <span className="chart-two-lines">
      <span>{first}</span>
      {second ? <span>{second}</span> : null}
    </span>
  );
}
