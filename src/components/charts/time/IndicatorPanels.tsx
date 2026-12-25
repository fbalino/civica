import type { CSSProperties, ReactNode } from "react";

import {
  ChartFigure,
  Legend,
  Plot,
  PlotAnchor,
  PlotArea,
  PlotDot,
  PlotLabel,
  PlotLine,
  axisGutter,
  type ChartAbsence,
  type ChartMark,
  type ChartTable,
  type FigureText,
} from "@/components/charts";
import { DataValueState } from "@/components/DataValueState";
import {
  assignColors,
  bandPath,
  CHART_INTERVAL,
  estimateTextWidth,
  formatChartValue,
  LAYOUT_WIDTH,
  linearScale,
  joinWords,
  needsEdge,
  layoutsAttribute,
  linePath,
  publisherColor,
  tickLayouts,
  timeScale,
  type LinearScale,
  type TimeScale,
  type ValueFormat,
} from "@/lib/charts";
import { Panel, PanelStack } from "./PanelStack";
import { isObserved, missingYears, placeNames, rowsIn, yearList, yearWindow, type Observed, type YearValue } from "./years";

export interface PanelCountry {
  key: string;
  label: string;
  /** Keeps a country's colour when the set changes. Default: the kit's order. */
  color?: string;
}

/** One measure from one publisher, on that publisher's scale. */
export interface IndicatorPanel {
  id: string;
  measure: string;
  /** Publisher and release, in words. */
  publisher: string;
  /** The caller's `<SourceDot>` or `<ValueOriginNote>`, set beside the publisher. */
  provenance?: ReactNode;
  /** For a publisher without a colour of its own. Default: the one `publisherColor` gives. */
  color?: string;
  /** The full range the publisher defines, never the range of the data. */
  range: readonly [low: number, high: number];
  /** What the ends mean: "Higher means stronger rule of law". */
  reading: string;
  format?: ValueFormat;
  /** Longest step in years between two values that still draws a line. Default 1. */
  cadence?: number;
  /** For `low` and `high`, when the publisher prints them more finely than the value. */
  intervalFormat?: ValueFormat;
  /** What the publisher calls `low` and `high`: "90% interval". */
  intervalName?: string;
  /** Values as published, by country key. */
  values: Readonly<Record<string, readonly YearValue[]>>;
  /** Why the panel has nothing to draw, when the reason is known. */
  absence?: ChartAbsence;
}

export interface IndicatorPanelsProps extends FigureText {
  /** One country: each publisher's own colour, with the latest value in large type. Several: one colour each, named at the line ends. */
  countries: readonly PanelCountry[];
  panels: readonly IndicatorPanel[];
  /** First and last year drawn. Default: every year any panel holds. The table always has them all. */
  years?: readonly [number, number];
  /** Stretches of history a reader needs, shaded in every panel. */
  periods?: readonly { from: number; to: number; label: string }[];
}

const HEIGHT = { one: 100, several: 140 } as const;
/** What the list of names leaves for a name: its width in time.css less the key, the year and the gaps. */
const NAME_ROOM = 122;
const ALL_YEARS = [-Infinity, Infinity] as const;

const printed = (point: Observed, format?: ValueFormat) => formatChartValue(point.value, format);
const hasInterval = (point: YearValue): point is Observed & { low: number; high: number } =>
  point.value !== null && point.low !== undefined && point.high !== undefined;
const interval = (point: YearValue, { format, intervalFormat = format }: IndicatorPanel) =>
  hasInterval(point) ? `${formatChartValue(point.low, intervalFormat)} to ${formatChartValue(point.high, intervalFormat)}` : null;
const withInterval = (point: Observed, panel: IndicatorPanel) => {
  const range = interval(point, panel);
  return range ? `${printed(point, panel.format)} (${range})` : printed(point, panel.format);
};

interface DrawnSeries {
  country: PanelCountry;
  color: string;
  /** Every row in the window, with the years the publisher lists empty. */
  rows: YearValue[];
  observed: Observed[];
  all: Observed[];
}

/**
 * Each publisher's series in its own panel, on the publisher's own full scale,
 * over one shared year axis. Nothing is rescaled, flipped or joined across a
 * year without a value.
 */
export function IndicatorPanels({ countries, panels, years, periods = [], notes, ...frame }: IndicatorPanelsProps) {
  const window = years ?? yearWindow(panels.flatMap(({ values }) => countries.map(({ key }) => values[key] ?? [])));
  const single = countries.length === 1;
  const palette = assignColors(countries.map(({ key }) => key));
  const drawn = panels.map((panel) => ({
    panel,
    name: nameOf(panel, panels),
    series: countries.map((country): DrawnSeries => {
      const values = panel.values[country.key] ?? [];
      const rows = window ? rowsIn(values, window) : [];
      return {
        country,
        color: single ? (panel.color ?? publisherColor(panel.publisher)) : (country.color ?? palette.colorOf(country.key)),
        rows,
        observed: rows.filter(isObserved),
        all: rowsIn(values, ALL_YEARS).filter(isObserved),
      };
    }),
  }));
  if (!window || drawn.every(({ series }) => series.every(({ observed }) => observed.length === 0))) {
    return <ChartFigure {...frame} notes={notes} absence={sharedAbsence(panels)} />;
  }

  // Said once under the figure, not panel by panel.
  const nowhere = countries.filter(({ key }) => drawn.every(({ series }) => series.every(({ country, observed }) => country.key !== key || observed.length === 0)));
  const x = timeScale({ domain: window });
  const scales = panels.map(({ range: [low, high], format }) =>
    linearScale({ domain: [low, high], axis: "y", ticks: low < 0 && high > 0 ? [low, 0, high] : [low, high], format: { digits: undefined, unit: format?.unit } }),
  );
  const gutter = axisGutter(...scales);
  const heldIntervals = drawn.some(({ series }) => series.some(({ observed }) => observed.some(hasInterval)));
  const markOf = (panel: IndicatorPanel, year: number) => (single ? `${year}` : `${panel.id} ${year}`);
  const observedYears = (list: typeof drawn) =>
    [...new Set(list.flatMap(({ series }) => series.flatMap(({ observed }) => observed.map(({ year }) => year))))].sort((a, b) => a - b);
  const allYears = observedYears(drawn);
  /** Periods named so far: only the first panel that shows one prints its name. */
  const labelled = new Set<unknown>();
  const yearsShown = tickLayouts(x.ticks, { narrow: gutter, wide: gutter });

  return (
    <ChartFigure
      {...frame}
      legend={
        // Several countries are named in every panel, with their colours; only the interval needs a key.
        heldIntervals ? (
          <Legend
            items={
              single
                ? [{ label: "Publisher’s interval", color: CHART_INTERVAL }]
                : [{ label: "Publisher’s interval, in the country’s colour", color: CHART_INTERVAL }]
            }
          />
        ) : undefined
      }
      notes={<PanelNotes drawn={drawn} window={window} single={single}>{notes}{nowhere.length > 0 ? <p>No measure has a value for {joinWords(nowhere.map(({ label }) => label))} in these years.</p> : null}</PanelNotes>}
      marks={single ? yearMarks(drawn, allYears) : drawn.flatMap((one) => panelMarks(one, observedYears([one]), markOf))}
      table={single ? yearTable(drawn) : countryTable(drawn, countries)}
    >
      <PanelStack scale={x} gutter={gutter}>
        {drawn.map(({ panel, series }, i) => {
          const held = series.filter(({ observed }) => observed.length > 0);
          const missing = series.filter(({ country, observed }) => observed.length === 0 && !nowhere.includes(country));
          const widestValue = Math.max(0, ...held.map(({ observed }) => estimateTextWidth(printed(observed[observed.length - 1], panel.format), 13)));
          const names = placeNames(
            held.map(({ country, observed }) => ({ key: country.key, label: country.label, y: scales[i](observed[observed.length - 1].value) })),
            { height: single ? HEIGHT.one : HEIGHT.several, width: NAME_ROOM - widestValue },
          );
          const [low, high] = panel.range;
          const shaded = held.length === 0 ? [] : periods.filter(({ from, to }) => to > firstYear(held) && from < window[1]);
          const named = shaded.filter((period) => !labelled.has(period));
          for (const period of named) labelled.add(period);
          return (
            <Panel
              key={panel.id}
              title={panel.measure}
              details={
                <>
                  <div className="time-panel__detail">{panel.publisher}{panel.provenance ? <> {panel.provenance}</> : null}</div>
                  <div className="time-panel__detail">
                    {formatChartValue(low, { unit: panel.format?.unit })} to {formatChartValue(high, { unit: panel.format?.unit })}. {panel.reading}.
                  </div>
                  {held.length > 0 && missing.length > 0 ? <div className="time-panel__detail">No value for these years: {joinWords(missing.map(({ country }) => country.label))}.</div> : null}
                </>
              }
              asideKind={single ? "value" : "names"}
              aside={held.length === 0 ? undefined : single ? <Latest panel={panel} observed={held[0].observed} /> : <Names panel={panel} series={series} centres={names.centres} />}
              headroom={named.length > 0}
            >
              {held.length === 0 ? (
                <div className="time-panel__absent">
                  <DataValueState status={panel.absence?.status ?? "missing"} />
                  <div>{panel.absence?.reason ?? "Civica holds no value for these years."}</div>
                </div>
              ) : (
                <Plot
                  height={names.height}
                  start={gutter}
                  y={{ scale: scales[i], grid: false }}
                  spans={shaded.map(({ from, to }) => ({ kind: "period", from: x(Math.max(from, window[0])), to: x(Math.min(to, window[1])) }))}
                  labels={
                    <>
                      <StartLabel x={x} first={firstYear(held)} gutter={gutter} />
                      {named.map((period) => <PeriodLabel key={period.label} x={x} period={period} window={window} />)}
                    </>
                  }
                >
                  <PanelGrid x={x} layouts={yearsShown} y={scales[i]} from={x(firstYear(held))} />
                  {(single ? allYears : observedYears([drawn[i]])).map((year) => (
                    <PlotAnchor key={year} x={x(year)} mark={markOf(panel, year)} />
                  ))}
                  {held.map((one) => <Intervals key={one.country.key} series={one} panel={panel} x={x} y={scales[i]} wash={!single} />)}
                  {held.map((one) => <Line key={one.country.key} series={one} panel={panel} x={x} y={scales[i]} />)}
                </Plot>
              )}
            </Panel>
          );
        })}
      </PanelStack>
    </ChartFigure>
  );
}

/** Two publishers may measure "Rule of Law"; then each is called by its publisher too. */
const nameOf = ({ id, measure, publisher }: IndicatorPanel, panels: readonly IndicatorPanel[]) =>
  panels.some((other) => other.id !== id && other.measure === measure) ? `${measure}, ${publisher}` : measure;

/** One reason for the whole figure, or each panel's own when they differ. */
function sharedAbsence(panels: readonly IndicatorPanel[]): ChartAbsence {
  const absences = panels.map((panel) => ({
    name: nameOf(panel, panels),
    absence: panel.absence ?? ({ status: "missing", reason: "Civica holds no value for these years." } as const),
  }));
  const [first] = absences;
  if (!first || absences.every(({ absence }) => absence.status === first.absence.status && absence.reason === first.absence.reason)) {
    return first?.absence ?? { status: "missing", reason: "Civica holds no value for these measures and years." };
  }
  return {
    status: absences.every(({ absence }) => absence.status === first.absence.status) ? first.absence.status : "missing",
    reason: absences.map(({ name, absence }) => <p key={name}>{name}: {absence.reason}</p>),
  };
}

const firstYear = (series: readonly DrawnSeries[]) => Math.min(...series.map(({ observed }) => observed[0].year));

/** The frame starts with the series; before it only a dotted baseline runs on. */
function PanelGrid({ x, layouts, y, from }: { x: TimeScale; layouts: ReturnType<typeof tickLayouts>; y: LinearScale; from: number }) {
  return (
    <>
      <g className="chart-grid">
        {x.ticks.map(({ at }, i) =>
          at > from && layouts[i].length > 0 ? (
            <line key={at} x1={`${at}%`} x2={`${at}%`} y1="0" y2="100%" data-layouts={layoutsAttribute(layouts[i])} />
          ) : null,
        )}
        {y.ticks.map(({ at }) => <line key={`y ${at}`} x1={`${from}%`} x2="100%" y1={`${at}%`} y2={`${at}%`} />)}
      </g>
      {from > 0 ? (
        <g className="time-before">
          <line x1="0" x2={`${from}%`} y1="100%" y2="100%" />
          <line x1={`${from}%`} x2={`${from}%`} y1="0" y2="100%" />
        </g>
      ) : null}
    </>
  );
}

/** "from 1996", where the space before the series can hold it. */
function StartLabel({ x, first, gutter }: { x: TimeScale; first: number; gutter: number }) {
  const text = `from ${first}`;
  const room = (width: number) => (x(first) / 100) * (width - gutter) >= estimateTextWidth(text) + 8;
  if (!room(LAYOUT_WIDTH.wide)) return null;
  return <PlotLabel x={x(first)} y={100} dx={-6} dy={-11} align="end" soft wideOnly={!room(LAYOUT_WIDTH.narrow)}>{text}</PlotLabel>;
}

function PeriodLabel({ x, period, window }: { x: TimeScale; period: { from: number; to: number; label: string }; window: readonly [number, number] }) {
  const [from, to] = [x(Math.max(period.from, window[0])), x(Math.min(period.to, window[1]))];
  const centre = (from + to) / 2;
  const align = centre < 25 ? "start" : centre > 75 ? "end" : "center";
  return <PlotLabel x={align === "start" ? from : align === "end" ? to : centre} y={0} dy={-11} align={align} soft>{period.label}</PlotLabel>;
}

interface SeriesDrawing {
  series: DrawnSeries;
  panel: IndicatorPanel;
  x: TimeScale;
  y: LinearScale;
}

function Line({ series: { rows, color }, panel, x, y }: SeriesDrawing) {
  const path = linePath(rows, { x: ({ year }) => year, y: ({ value }) => value, xScale: x, yScale: y, maxStep: panel.cadence ?? 1 });
  const last = path.points[path.points.length - 1];
  return (
    <>
      <PlotLine d={path.d} color={color} />
      {path.points.filter((point) => point.alone && point !== last).map((point) => <PlotDot key={point.x} x={point.x} y={point.y} r={3} color={color} at={point.x / 100} />)}
      <PlotDot x={last.x} y={last.y} r={4} color={color} at={1} />
    </>
  );
}

/** A band over consecutive years, and a short box for a year that has the only interval. */
function Intervals({ series: { rows, color }, panel, x, y, wash }: SeriesDrawing & { wash: boolean }) {
  const held = rows.filter(hasInterval);
  const cadence = panel.cadence ?? 1;
  const fill = wash ? color : CHART_INTERVAL;
  const alone = held.filter(({ year }) => !held.some((other) => other.year !== year && Math.abs(other.year - year) <= cadence));
  return (
    <>
      <PlotArea
        d={bandPath(rows, { x: ({ year }) => year, low: (row) => (hasInterval(row) ? row.low : null), high: (row) => (hasInterval(row) ? row.high : null), xScale: x, yScale: y, maxStep: cadence })}
        color={fill}
        wash={wash}
      />
      {alone.map(({ year, low, high }) => (
        <rect
          key={year}
          className={wash ? "time-interval time-interval--country" : "time-interval"}
          data-enter="fade"
          x={`${x(year)}%`}
          y={`${y(high)}%`}
          height={`${Math.round((y(low) - y(high)) * 100) / 100}%`}
          fill={fill}
          stroke={wash ? color : undefined}
          style={{ "--at": 1 } as CSSProperties}
        />
      ))}
    </>
  );
}

/** One country: the latest value, its year and the newest interval held. */
function Latest({ panel, observed }: { panel: IndicatorPanel; observed: readonly Observed[] }) {
  const last = observed[observed.length - 1];
  const bounded = observed.filter(hasInterval).at(-1);
  return (
    <>
      <div className="time-latest">{printed(last, panel.format)}</div>
      <div className="time-panel__detail">{last.year}</div>
      {bounded ? (
        <div className="time-panel__detail">
          {bounded.year === last.year ? "" : `${bounded.year}: `}{interval(bounded, panel)}
          {panel.intervalName ? <span className="time-latest__interval">{panel.intervalName}</span> : null}
        </div>
      ) : null}
    </>
  );
}

/** Several countries: names and latest values, beside the ends of their lines when there is room. */
function Names({ panel, series, centres }: { panel: IndicatorPanel; series: readonly DrawnSeries[]; centres: ReadonlyMap<string, number> }) {
  const held = series.filter(({ observed }) => observed.length > 0).sort((a, b) => (centres.get(a.country.key) ?? 0) - (centres.get(b.country.key) ?? 0));
  return (
      <ul className="time-names">
        {held.map(({ country, color, observed }) => {
          const last = observed[observed.length - 1];
          return (
            <li key={country.key} style={{ "--time-y": `${centres.get(country.key)}px` } as CSSProperties}>
              <span className="chart-key" data-shape="line" data-edge={needsEdge(color) ? "" : undefined} style={{ "--chart-mark": color } as CSSProperties} aria-hidden="true" />
              <span className="time-names__name">{country.label}</span>
              <span className="time-names__value">{printed(last, panel.format)}</span>
              <span className="time-names__year">{last.year}</span>
            </li>
          );
        })}
      </ul>
  );
}

interface DrawnPanel {
  panel: IndicatorPanel;
  /** The measure, with its publisher where another panel measures something of the same name. */
  name: string;
  series: DrawnSeries[];
}

function yearMarks(drawn: readonly DrawnPanel[], years: readonly number[]): ChartMark[] {
  return years.map((year) => ({
    id: `${year}`,
    title: `${year}`,
    rows: drawn.flatMap(({ panel, name, series: [{ observed }] }) => {
      if (observed.length === 0 || year < observed[0].year || year > observed[observed.length - 1].year) return [];
      const point = observed.find((candidate) => candidate.year === year);
      return [{ label: name, value: point ? withInterval(point, panel) : "No value" }];
    }),
  }));
}

function panelMarks({ panel, name, series }: DrawnPanel, years: readonly number[], markOf: (panel: IndicatorPanel, year: number) => string): ChartMark[] {
  return years.map((year) => ({
    id: markOf(panel, year),
    title: `${name}, ${year}`,
    rows: series.map(({ country, color, observed }) => {
      const point = observed.find((candidate) => candidate.year === year);
      return { label: country.label, color, value: point ? withInterval(point, panel) : "No value" };
    }),
  }));
}

const newestFirst = (series: readonly DrawnSeries[]) =>
  [...new Set(series.flatMap(({ all }) => all.map(({ year }) => year)))].sort((a, b) => b - a);

const cellOf = (panel: IndicatorPanel, { all }: DrawnSeries, year: number) => {
  const point = all.find((candidate) => candidate.year === year);
  return point ? withInterval(point, panel) : "No value";
};

function yearTable(drawn: readonly DrawnPanel[]): ChartTable {
  return {
    columns: [{ label: "Year" }, ...drawn.map(({ name }) => ({ label: name, numeric: true }))],
    rows: newestFirst(drawn.flatMap(({ series }) => series)).map((year) => ({
      id: `${year}`,
      cells: [year, ...drawn.map(({ panel, series }) => cellOf(panel, series[0], year))],
    })),
  };
}

function countryTable(drawn: readonly DrawnPanel[], countries: readonly PanelCountry[]): ChartTable {
  return {
    columns: [{ label: "Measure and year" }, ...countries.map(({ label }) => ({ label, numeric: true }))],
    rows: drawn.flatMap(({ panel, name, series }) =>
      newestFirst(series).map((year) => ({
        id: `${panel.id} ${year}`,
        cells: [`${name}, ${year}`, ...series.map((one) => cellOf(panel, one, year))],
      })),
    ),
  };
}

/** Says in words what the drawing leaves open: years inside a series without a value, and years outside the window. */
function PanelNotes({ drawn, window, single, children }: { drawn: readonly DrawnPanel[]; window: readonly [number, number]; single: boolean; children?: ReactNode }) {
  const gaps = drawn.flatMap(({ panel, name: measure, series }) => {
    const missing = series.map((one) => ({ name: one.country.label, years: yearList(missingYears(one.rows, panel.cadence ?? 1)) }));
    const open = missing.filter(({ years }) => years !== "");
    if (open.length === 0) return [];
    const shared = open.length === series.length && open.every(({ years }) => years === open[0].years);
    if (single || shared) return [`${measure} has no value for ${open[0].years}.`];
    return open.map(({ name, years }) => `${measure} has no value for ${name} in ${years}.`);
  });
  const earlier = drawn.flatMap(({ name, series }) => {
    const first = Math.min(...series.flatMap(({ all }) => (all.length > 0 ? [all[0].year] : [])));
    return first < window[0] ? [`${name} goes back to ${first}; the table has the years before ${window[0]}.`] : [];
  });
  // Said once, however many panels it is true of.
  const bare = single ? drawn.flatMap(({ name, series: [{ observed }] }) => (observed.length > 0 && !observed.some(hasInterval) ? [name] : [])) : [];
  const drawnNow = single ? drawn.filter(({ series: [{ observed }] }) => observed.length > 0).length : 0;
  if (gaps.length + earlier.length + bare.length === 0 && !children) return null;
  return (
    <>
      {bare.length > 0 ? <p>{bare.length === drawnNow ? "No interval is drawn around these values." : `No interval is drawn for ${joinWords(bare)}.`}</p> : null}
      {gaps.length > 0 ? <p>{gaps.join(" ")} The line stops there.</p> : null}
      {earlier.length > 0 ? <p>{earlier.join(" ")}</p> : null}
      {children}
    </>
  );
}
