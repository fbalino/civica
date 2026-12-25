import type { CSSProperties, ReactNode } from "react";

import {
  ChartFigure,
  Legend,
  Plot,
  PlotBar,
  PlotDot,
  PlotLabel,
  PlotLine,
  RowPlot,
  type ChartFigureProps,
  type ChartMark,
  type ChartTable,
} from "@/components/charts";
import {
  CHART_CONTEXT,
  CHART_NEUTRAL,
  CHART_SELECTED,
  CHART_TEXT,
  estimateTextWidth,
  formatChartValue,
  linearScale,
  round2,
  spreadLabels,
  type ValueFormat,
} from "@/lib/charts";
import { changesOf, type Changed, type ChangeItem } from "./differences";
import { joinWords } from "./years";

export interface ChangeFigureProps extends Pick<ChartFigureProps, "id" | "title" | "headingLevel" | "description" | "source"> {
  items: readonly ChangeItem[];
  /** The two dates, as readers should see them. */
  dates: readonly [earlier: string, later: string];
  scale: {
    /** The full range the publisher defines, never the range of the data. */
    range: readonly [low: number, high: number];
    ticks?: readonly number[];
    /** The measure and its unit: "Estimate, −2.5 to 2.5". */
    title: string;
    /** What the ends mean, in a word or two each. */
    ends?: readonly [low: string, high: string];
  };
  /** Decimals are fixed so that the change agrees with the two printed values. */
  format: ValueFormat & { digits: number };
  /** `change` puts the largest rise first. Default. */
  order?: "change" | "given";
  /** What `range` on an item is: "Range with neighbouring years". */
  rangeName?: string;
  /** Heading of the first column of the table. Default "Country". */
  itemName?: string;
  notes?: ReactNode;
}

const colorOf = (item: ChangeItem) => (item.selected ? CHART_SELECTED : CHART_NEUTRAL);

/** Everything the two forms share: order, words for each change, table and notes. */
function changeFigure({ items, dates, format, order, rangeName = "Range of the change", itemName = "Country", notes, id, title, headingLevel, description, source }: ChangeFigureProps) {
  const { drawn, missing } = changesOf(items, format.digits, order);
  const print = (value: number) => formatChartValue(value, format);
  const signed = (value: number) => formatChartValue(value, { ...format, signed: true });
  const span = ({ range }: ChangeItem) => (range ? `${signed(range.low)} to ${signed(range.high)}` : null);
  const ranged = drawn.some(({ range }) => range);
  const marks: ChartMark[] = drawn.map((item) => ({
    id: item.id,
    title: item.label,
    rows: [
      { label: dates[0], value: print(item.from) },
      { label: dates[1], value: print(item.to) },
      { label: "Change", value: signed(item.change) },
      ...(item.range ? [{ label: rangeName, value: span(item) as string }] : []),
    ],
  }));
  const table: ChartTable = {
    columns: [{ label: itemName }, { label: dates[0], numeric: true }, { label: dates[1], numeric: true }, { label: "Change", numeric: true }, ...(ranged ? [{ label: rangeName, numeric: true }] : [])],
    rows: [...drawn, ...missing.map((item) => ({ ...item, change: null }))].map((item) => ({
      id: item.id,
      cells: [
        item.label,
        item.from === null ? "No value" : print(item.from),
        item.to === null ? "No value" : print(item.to),
        item.change === null ? "Not calculated" : signed(item.change),
        ...(ranged ? [span(item) ?? "Not stated"] : []),
      ],
    })),
  };
  const without = (which: "from" | "to") => missing.filter((item) => item[which] === null).map(({ label }) => label);
  const absent = [
    { names: without("from"), date: dates[0] },
    { names: without("to"), date: dates[1] },
  ].filter(({ names }) => names.length > 0);
  return {
    drawn,
    signed,
    print,
    figure: {
      id,
      title,
      headingLevel,
      description,
      source,
      marks,
      table,
      notes: (
        <>
          <p>Change is Civica’s subtraction of the publisher’s two values.</p>
          {absent.map(({ names, date }) => <p key={date}>Not drawn, because there is no value for {date}: {joinWords(names)}.</p>)}
          {notes}
        </>
      ),
    },
  };
}

const NOTHING = { status: "missing", reason: "No item has a value on both dates, so there is no change to show." } as const;

/**
 * One row per thing: an open dot for the earlier date, a filled one for the
 * later, and the signed change in figures. For any number of rows, and the
 * form to use on phones.
 */
export function ChangeDumbbell(props: ChangeFigureProps) {
  const { drawn, signed, figure } = changeFigure(props);
  if (drawn.length === 0) return <ChartFigure {...figure} absence={NOTHING} />;
  const x = linearScale({ domain: props.scale.range, ticks: props.scale.ticks });
  const ranged = drawn.some(({ range }) => range);
  const clamp = (value: number) => Math.max(props.scale.range[0], Math.min(props.scale.range[1], value));
  return (
    <ChartFigure
      {...figure}
      legend={
        <Legend
          items={[
            { label: props.dates[0], color: CHART_NEUTRAL, shape: "ring" },
            { label: props.dates[1], color: CHART_NEUTRAL, shape: "dot" },
            ...(ranged ? [{ label: props.rangeName ?? "Range of the change", color: CHART_NEUTRAL, shape: "line" as const }] : []),
          ]}
        />
      }
    >
      <RowPlot
        x={{ scale: x, title: scaleTitle(props.scale) }}
        valueTitle="Change"
        rowHeight={ranged ? 30 : 26}
        rows={drawn.map((item) => ({
          id: item.id,
          label: item.label,
          value: signed(item.change),
          selected: item.selected,
          marks: (
            <>
              <PlotBar x0={x(item.from)} x1={x(item.to)} thickness={4} color={CHART_CONTEXT} />
              {item.range ? (
                <line
                  className="time-whisker"
                  x1={`${x(clamp(item.from + item.range.low))}%`}
                  x2={`${x(clamp(item.from + item.range.high))}%`}
                  y1="50%"
                  y2="50%"
                  transform="translate(0 10)"
                  stroke={colorOf(item)}
                />
              ) : null}
              <PlotDot x={x(item.from)} color={colorOf(item)} hollow />
              <PlotDot x={x(item.to)} color={colorOf(item)} />
            </>
          ),
        }))}
      />
    </ChartFigure>
  );
}

const scaleTitle = ({ title, ends }: ChangeFigureProps["scale"]) => (ends ? `${title}. Left is ${ends[0]}, right is ${ends[1]}.` : title);

const END_NAME = { wide: 170, narrow: 92 } as const;

/** Tallest stack of names the slope must hold, in pixels, when each may wrap at `width`. */
const stackOf = (names: readonly string[], width: number) =>
  names.reduce((sum, name) => sum + Math.ceil((estimateTextWidth(name) * 1.1) / width) * CHART_TEXT.line, 0);

/**
 * One line per thing between two dates. Shows order and crossings that a
 * dumbbell hides; use it for up to about twelve things that are not bunched.
 * Values stand at the start of each line, names and values at its end.
 */
export function ChangeSlope(props: ChangeFigureProps) {
  const { drawn, print, signed, figure } = changeFigure(props);
  if (drawn.length === 0) return <ChartFigure {...figure} absence={NOTHING} />;
  const { range: [low, high], ends, title } = props.scale;
  const y = linearScale({ domain: [low, high], axis: "y", ticks: low < 0 && high > 0 ? [low, 0, high] : [low, high] });
  const names = drawn.map((item) => `${item.label} ${print(item.to)} (${signed(item.change)})`);
  const height = Math.max(320, stackOf(names, END_NAME.wide));
  const heightNarrow = Math.max(360, stackOf(names, END_NAME.narrow));
  const starts = { wide: startLabels(drawn, y, height), narrow: startLabels(drawn, y, heightNarrow) };
  const room = Math.max(...drawn.map((item) => estimateTextWidth(print(item.from)))) + 22;
  const dated = { ticks: [{ at: 0, label: props.dates[0] }, { at: 100, label: props.dates[1] }] };
  // The selected line is drawn last, over the others.
  const layered = [...drawn].sort((a, b) => Number(Boolean(a.selected)) - Number(Boolean(b.selected)));
  return (
    <ChartFigure {...figure}>
      <div className="chart-axis-title" aria-hidden="true">{title}</div>
      <div className="time-slope" style={{ "--time-gutter": `${room}px` } as CSSProperties}>
        <Plot
          height={height}
          heightNarrow={heightNarrow}
          x={{ scale: dated, grid: true }}
          endLabels={drawn.map((item, i) => ({ key: item.id, label: names[i], y: y(item.to), color: colorOf(item) }))}
          labels={
            <>
              {[high, low].map((end, i) => (
                <PlotLabel key={end} x={50} y={y(end)} dy={i === 0 ? 10 : -10} soft>
                  {formatChartValue(end, { unit: props.format.unit })}{ends ? `, ${ends[i === 0 ? 1 : 0]}` : ""}
                </PlotLabel>
              ))}
              {drawn.map((item) => (
                <PlotLabel key={item.id} x={0} y={starts.wide.get(item.id) as number} yNarrow={starts.narrow.get(item.id)} dx={-18} align="end">
                  {print(item.from)}
                </PlotLabel>
              ))}
            </>
          }
        >
          <g className="chart-grid">
            {y.ticks.map(({ at }) => <line key={at} x1="0" x2="100%" y1={`${at}%`} y2={`${at}%`} />)}
          </g>
          {(["wide", "narrow"] as const).map((layout) => (
            <g key={layout} className="time-lead" data-layout={layout}>
              {drawn.map((item) => (
                <line key={item.id} x1="-6" x2="-14" y1={`${y(item.from)}%`} y2={`${starts[layout].get(item.id)}%`} />
              ))}
            </g>
          ))}
          {layered.map((item) => (
            <g key={item.id} className="time-slope__line">
              <PlotLine d={`M0 ${y(item.from)}L100 ${y(item.to)}`} color={colorOf(item)} />
              {/* Points along the line for the pointer: the box around a sloping line would claim its neighbours' space. */}
              {[20, 40, 60, 80].map((at) => (
                <circle key={at} className="time-hit" cx={`${at}%`} cy={`${round2(y(item.from) + ((y(item.to) - y(item.from)) * at) / 100)}%`} r="1" data-mark={item.id} />
              ))}
              <PlotDot x={0} y={y(item.from)} color={colorOf(item)} r={4} hollow mark={item.id} />
              <PlotDot x={100} y={y(item.to)} color={colorOf(item)} r={4} mark={item.id} />
            </g>
          ))}
        </Plot>
      </div>
    </ChartFigure>
  );
}

function startLabels(items: readonly Changed[], y: (value: number) => number, height: number): Map<string, number> {
  const centres = spreadLabels(items.map(({ id, from }) => ({ key: id, at: (y(from) / 100) * height, size: CHART_TEXT.line })), height);
  return new Map([...centres].map(([id, centre]) => [id, round2((centre / height) * 100)]));
}
