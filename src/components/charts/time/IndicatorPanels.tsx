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
  type ChartAbsence,
  type ChartFigureProps,
  type ChartMark,
  type ChartTable,
} from "@/components/charts";
import { DataValueState } from "@/components/DataValueState";
import {
  assignColors,
  bandPath,
  CHART_INTERVAL,
  CHART_NEUTRAL,
  estimateTextWidth,
  formatChartValue,
  LAYOUT_WIDTH,
  linearScale,
  linePath,
  timeScale,
  type LinearScale,
  type TimeScale,
  type ValueFormat,
} from "@/lib/charts";
import { Panel, panelGutter, PanelStack } from "./PanelStack";
import { joinWords, missingYears, observedIn, placeNames, yearList, yearWindow, type Observed, type YearValue } from "./years";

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
  publisher: ReactNode;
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

export interface IndicatorPanelsProps extends Pick<ChartFigureProps, "id" | "title" | "headingLevel" | "description" | "source"> {
  /** One country: ink, with its latest value in large type. Several: one colour each, named at the line ends. */
  countries: readonly PanelCountry[];
  panels: readonly IndicatorPanel[];
  /** First and last year drawn. Default: every year any panel holds. The table always has them all. */
  years?: readonly [number, number];
  /** Stretches of history a reader needs, shaded in every panel. */
  periods?: readonly { from: number; to: number; label: string }[];
  notes?: ReactNode;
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
    series: countries.map((country): DrawnSeries => ({
      country,
      color: single ? CHART_NEUTRAL : (country.color ?? palette.colorOf(country.key)),
      observed: window ? observedIn(panel.values[country.key] ?? [], window) : [],
      all: observedIn(panel.values[country.key] ?? [], ALL_YEARS),
    })),
  }));
  if (!window || drawn.every(({ series }) => series.every(({ observed }) => observed.length === 0))) {
    const absence = panels.find((panel) => panel.absence)?.absence;
    return <ChartFigure {...frame} absence={absence ?? { status: "missing", reason: "Civica holds no value for these measures and years." }} />;
  }

  const x = timeScale({ domain: window });
  const scales = panels.map(({ range: [low, high], format }) =>
    linearScale({ domain: [low, high], axis: "y", ticks: low < 0 && high > 0 ? [low, 0, high] : [low, high], format: { digits: undefined, unit: format?.unit } }),
  );
  const gutter = panelGutter(scales);
  const heldIntervals = drawn.some(({ series }) => series.some(({ observed }) => observed.some(hasInterval)));
  const markOf = (panel: IndicatorPanel, year: number) => (single ? `${year}` : `${panel.id} ${year}`);
  const observedYears = (list: typeof drawn) =>
    [...new Set(list.flatMap(({ series }) => series.flatMap(({ observed }) => observed.map(({ year }) => year))))].sort((a, b) => a - b);
  const allYears = observedYears(drawn);
  /** Periods named so far: only the first panel that shows one prints its name. */
  const labelled = new Set<unknown>();

  return (
    <ChartFigure
      {...frame}
      legend={
        // Several countries are named in every panel, with their colours; only the interval needs a key.
        heldIntervals ? (
          <Legend
            items={
              single
                ? [{ label: "Published value", color: CHART_NEUTRAL, shape: "line" }, { label: "Publisher’s interval", color: CHART_INTERVAL }]
                : [{ label: "Publisher’s interval, tinted in the country’s colour", color: CHART_INTERVAL }]
            }
          />
        ) : undefined
      }
      notes={<PanelNotes drawn={drawn} window={window} single={single}>{notes}</PanelNotes>}
      marks={single ? yearMarks(drawn, allYears) : drawn.flatMap((one) => panelMarks(one, observedYears([one]), markOf))}
      table={single ? yearTable(drawn) : countryTable(drawn, countries)}
    >
      <PanelStack scale={x} gutter={gutter}>
        {drawn.map(({ panel, series }, i) => {
          const held = series.filter(({ observed }) => observed.length > 0);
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
                  <div className="time-panel__detail">{panel.publisher}</div>
                  <div className="time-panel__detail">
                    {formatChartValue(low, { unit: panel.format?.unit })} to {formatChartValue(high, { unit: panel.format?.unit })}. {panel.reading}.
                  </div>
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
                  y={{ scale: scales[i], grid: false }}
                  spans={shaded.map(({ from, to }) => ({ kind: "period", from: x(Math.max(from, window[0])), to: x(Math.min(to, window[1])) }))}
                  labels={
                    <>
                      <StartLabel x={x} first={firstYear(held)} gutter={gutter} />
                      {named.map((period) => <PeriodLabel key={period.label} x={x} period={period} window={window} />)}
                    </>
                  }
                >
                  <PanelGrid x={x} y={scales[i]} from={x(firstYear(held))} />
                  {(single ? allYears : observedYears([{ panel, series }])).map((year) => (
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

const firstYear = (series: readonly DrawnSeries[]) => Math.min(...series.map(({ observed }) => observed[0].year));

/** The frame starts with the series; before it only a dotted baseline runs on. */
function PanelGrid({ x, y, from }: { x: TimeScale; y: LinearScale; from: number }) {
  return (
    <>
      <g className="chart-grid">
        {x.ticks.filter(({ at }) => at > from).map(({ at }) => <line key={at} x1={`${at}%`} x2={`${at}%`} y1="0" y2="100%" />)}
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

function Line({ series: { observed, color }, panel, x, y }: SeriesDrawing) {
  const path = linePath(observed, { x: ({ year }) => year, y: ({ value }) => value, xScale: x, yScale: y, maxStep: panel.cadence ?? 1 });
  const last = path.points[path.points.length - 1];
  return (
    <>
      <PlotLine d={path.d} color={color} />
      {path.points.filter((point) => point.alone && point !== last).map((point) => <PlotDot key={point.x} x={point.x} y={point.y} r={3} color={color} />)}
      <PlotDot x={last.x} y={last.y} r={4} color={color} />
    </>
  );
}

/** A band over consecutive years, and a short box for a year that has the only interval. */
function Intervals({ series: { observed, color }, panel, x, y, wash }: SeriesDrawing & { wash: boolean }) {
  const held = observed.filter(hasInterval);
  const cadence = panel.cadence ?? 1;
  const fill = wash ? color : CHART_INTERVAL;
  const alone = held.filter(({ year }) => !held.some((other) => other.year !== year && Math.abs(other.year - year) <= cadence));
  return (
    <>
      <PlotArea
        d={bandPath(held, { x: ({ year }) => year, low: ({ low }) => low, high: ({ high }) => high, xScale: x, yScale: y, maxStep: cadence })}
        color={fill}
        wash={wash}
      />
      {alone.map(({ year, low, high }) => (
        <rect
          key={year}
          className={wash ? "time-interval chart-area--wash" : "time-interval"}
          x={`${x(year)}%`}
          y={`${y(high)}%`}
          height={`${Math.round((y(low) - y(high)) * 100) / 100}%`}
          fill={fill}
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
      <div className="time-panel__detail">
        {bounded ? `${bounded.year === last.year ? "" : `${bounded.year}: `}${interval(bounded, panel)}` : "No interval held"}
        {bounded && panel.intervalName ? <span className="time-latest__interval">{panel.intervalName}</span> : null}
      </div>
    </>
  );
}

/** Several countries: names and latest values, beside the ends of their lines when there is room. */
function Names({ panel, series, centres }: { panel: IndicatorPanel; series: readonly DrawnSeries[]; centres: ReadonlyMap<string, number> }) {
  const held = series.filter(({ observed }) => observed.length > 0).sort((a, b) => (centres.get(a.country.key) ?? 0) - (centres.get(b.country.key) ?? 0));
  const absent = series.filter(({ observed }) => observed.length === 0);
  return (
    <>
      <ul className="time-names">
        {held.map(({ country, color, observed }) => {
          const last = observed[observed.length - 1];
          return (
            <li key={country.key} style={{ "--time-y": `${centres.get(country.key)}px` } as CSSProperties}>
              <span className="chart-key" data-shape="line" style={{ "--chart-mark": color } as CSSProperties} aria-hidden="true" />
              <span className="time-names__name">{country.label}</span>
              <span className="time-names__value">{printed(last, panel.format)}</span>
              <span className="time-names__year">{last.year}</span>
            </li>
          );
        })}
      </ul>
      {absent.length > 0 ? <div className="time-panel__detail time-names__absent">No value held: {joinWords(absent.map(({ country }) => country.label))}</div> : null}
    </>
  );
}

interface DrawnPanel {
  panel: IndicatorPanel;
  series: DrawnSeries[];
}

function yearMarks(drawn: readonly DrawnPanel[], years: readonly number[]): ChartMark[] {
  return years.map((year) => ({
    id: `${year}`,
    title: `${year}`,
    rows: drawn.flatMap(({ panel, series: [{ observed }] }) => {
      if (observed.length === 0 || year < observed[0].year || year > observed[observed.length - 1].year) return [];
      const point = observed.find((candidate) => candidate.year === year);
      return [{ label: panel.measure, value: point ? withInterval(point, panel) : "No value" }];
    }),
  }));
}

function panelMarks({ panel, series }: DrawnPanel, years: readonly number[], markOf: (panel: IndicatorPanel, year: number) => string): ChartMark[] {
  return years.map((year) => ({
    id: markOf(panel, year),
    title: `${panel.measure}, ${year}`,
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
    columns: [{ label: "Year" }, ...drawn.map(({ panel }) => ({ label: panel.measure, numeric: true }))],
    rows: newestFirst(drawn.flatMap(({ series }) => series)).map((year) => ({
      id: `${year}`,
      cells: [year, ...drawn.map(({ panel, series }) => cellOf(panel, series[0], year))],
    })),
  };
}

function countryTable(drawn: readonly DrawnPanel[], countries: readonly PanelCountry[]): ChartTable {
  return {
    columns: [{ label: "Measure and year" }, ...countries.map(({ label }) => ({ label, numeric: true }))],
    rows: drawn.flatMap(({ panel, series }) =>
      newestFirst(series).map((year) => ({
        id: `${panel.id} ${year}`,
        cells: [`${panel.measure}, ${year}`, ...series.map((one) => cellOf(panel, one, year))],
      })),
    ),
  };
}

/** Says in words what the drawing leaves open: years inside a series without a value, and years outside the window. */
function PanelNotes({ drawn, window, single, children }: { drawn: readonly DrawnPanel[]; window: readonly [number, number]; single: boolean; children?: ReactNode }) {
  const gaps = drawn.flatMap(({ panel, series }) => {
    const missing = series.map((one) => ({ name: one.country.label, years: yearList(missingYears(one.observed, panel.cadence ?? 1)) }));
    const open = missing.filter(({ years }) => years !== "");
    if (open.length === 0) return [];
    const shared = open.length === series.length && open.every(({ years }) => years === open[0].years);
    if (single || shared) return [`${panel.measure} has no value for ${open[0].years}.`];
    return open.map(({ name, years }) => `${panel.measure} has no value for ${name} in ${years}.`);
  });
  const earlier = drawn.flatMap(({ panel, series }) => {
    const first = Math.min(...series.flatMap(({ all }) => (all.length > 0 ? [all[0].year] : [])));
    return first < window[0] ? [`${panel.measure} goes back to ${first}; the table has the years before ${window[0]}.`] : [];
  });
  if (gaps.length + earlier.length === 0 && !children) return null;
  return (
    <>
      {gaps.length > 0 ? <p>{gaps.join(" ")} The line stops there.</p> : null}
      {earlier.length > 0 ? <p>{earlier.join(" ")}</p> : null}
      {children}
    </>
  );
}
