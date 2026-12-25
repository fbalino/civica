import { ChartFigure, Legend, Plot, PlotDot, PlotLabel, type FigureText } from "@/components/charts";
import { RuleLine } from "../Axis";
import {
  beeswarm,
  CHART_AMOUNT,
  CHART_CONTEXT,
  CHART_SELECTED,
  CHART_TEXT,
  formatChartValue,
  LAYOUT_WIDTH,
  joinWords,
  linearScale,
  logScale,
  round2,
  stackLabels,
  type StackedLabel,
  type Swarm,
  type ValueFormat,
  type ValueLabel,
} from "@/lib/charts";
import { figureNotes } from "./figure";
import { extremeText, summarize, type CountryValue } from "./summary";

export interface BeeswarmProps extends FigureText {
  /** The measure, with its unit. Heads the axis. */
  measure: string;
  values: readonly CountryValue[];
  format?: ValueFormat;
  /** A publisher's full range. Left out, round numbers around the values. */
  domain?: readonly [number, number];
  ticks?: readonly number[];
  /** Steps of ten, for amounts that run from thousands to billions. The figure says so. */
  powers?: boolean;
  /** Values above this stand as open dots at the end of the axis, and the notes name them, when a few would flatten all the others. */
  drawTo?: number;
  /** A stretch of the axis the title speaks of. */
  band?: { from: number; to: number; label: string };
  /** Key of the country the figure is about. Leave it out for a figure about them all. */
  selected?: string;
  /** Everyone who could have a value, such as 194 sovereign states. */
  population: { count: number; name: string };
  /** Where the values are already listed on the page, instead of a second table. */
  table?: { href: string; label: string };
  /** Dot radius in pixels. */
  radius?: number;
}

const LINE = CHART_TEXT.line;
/** How much larger the country the figure is about is, in pixels. */
const HERE = 3;
/** More dots than this shrink in the narrow layout. */
const CROWD = 100;
/** Between the names and the topmost dot. */
const CLEAR = 6;

interface Layout {
  height: number;
  /** Where the names end, in plot units. */
  under: number;
  /** Centre of each dot, in plot units of `height`. */
  dot: (key: string) => number;
  names: readonly (StackedLabel & { y: number; pointer: number })[];
}

/**
 * Every country as one dot, exactly at its value. The selected country is a
 * larger dot on a coloured line; it and both extremes are named above the swarm, each with a line down to its dot.
 */
export function Beeswarm({ measure, values, format, domain, ticks, powers = false, drawTo = Infinity, band, selected, population, table, radius = 4, notes, ...text }: BeeswarmProps) {
  const summary = summarize(values);
  if (!summary) {
    return <ChartFigure {...text} absence={{ status: "missing", reason: `None of the ${population.count} ${population.name} has a value.` }} />;
  }
  if (values.length > population.count) throw new RangeError(`${values.length} values for ${population.count} ${population.name}`);
  const { median } = summary;
  const beyond = summary.sorted.filter(({ value }) => value > drawTo).reverse();
  // Nothing has a place at zero where every step is ten times the last.
  const placeless = powers ? summary.sorted.filter(({ value }) => value <= 0) : [];
  const drawn = placeless.length === 0 ? summary : (summarize(values.filter(({ value }) => value > 0)) ?? summary);
  const { sorted, lowest, highest } = drawn;
  const print = (value: number) => formatChartValue(value, format);
  const reach = domain ?? spread(lowest[0].value, beyond.length > 0 ? drawTo : highest[0].value);
  const scale = powers ? logScale({ domain: reach, format: format?.unit ? { compact: true, unit: format.unit } : undefined }) : linearScale({ domain: reach, nice: !domain, ticks, format: format?.year ? { year: true } : undefined });
  // What lies beyond the axis stands at its end.
  const isBeyond = (value: number) => value > drawTo;
  const x = (value: number) => (isBeyond(value) ? 100 : scale(value));
  // A whole world of dots on a phone would be taller than the screen: they are smaller there.
  const sizes = { wide: radius, narrow: sorted.length > CROWD ? Math.min(radius, 3) : radius };
  const swarmOf = (layout: "wide" | "narrow") => beeswarm(sorted.map(({ key, value }) => ({ key, at: x(value), r: key === selected ? sizes[layout] + HERE : sizes[layout] })), { width: LAYOUT_WIDTH[layout], first: selected });
  const swarm = { wide: swarmOf("wide"), narrow: swarmOf("narrow") };
  const middle = x(median);
  const chosen = sorted.find(({ key }) => key === selected);
  const others = chosen ? CHART_CONTEXT : CHART_AMOUNT;
  // The selected country is named once, and equal values have one end.
  const ends = (highest[0].value === lowest[0].value ? [lowest] : [lowest, highest]).filter((at) => at[0].key !== selected);
  const named: ValueLabel[] = [
    ...(chosen ? [{ key: chosen.key, at: x(chosen.value), label: `${chosen.name} ${print(chosen.value)}`, strong: true }] : []),
    ...ends.map((at) => ({ key: at[0].key, at: x(at[0].value), label: `${extremeText(at, print)}${isBeyond(at[0].value) ? `${beyond.length > 1 ? `, and ${beyond.length - 1} more` : ""} above ${print(drawTo)}` : ""}` })),
  ];
  // The median is named under the dots, where nothing else is.
  const below = LINE + CLEAR;
  const layout = ({ height: swarmHeight, y: places }: Swarm, width: number): Layout => {
    const { lines, labels } = stackLabels(named, width);
    const band = lines * LINE + CLEAR;
    const height = band + swarmHeight + below;
    const units = (pixels: number) => round2((pixels / height) * 100);
    return {
      height,
      under: units(lines * LINE),
      dot: (key) => units(band + ((places.get(key) as number) / 100) * swarmHeight),
      names: labels.map((label) => {
        const top = (lines - 1 - label.line) * LINE;
        return { ...label, y: units(top + LINE / 2), pointer: units(top + LINE) };
      }),
    };
  };
  const wide = layout(swarm.wide, LAYOUT_WIDTH.wide);
  const narrow = layout(swarm.narrow, LAYOUT_WIDTH.narrow);
  const layouts = [["wide roomy", wide], ["narrow", narrow]] as const;
  const missing = population.count - values.length;
  return (
    <ChartFigure
      {...text}
      legend={
        <Legend
          items={[
            ...(chosen ? [{ label: chosen.name, color: CHART_SELECTED, shape: "dot" as const }] : []),
            ...(band ? [{ label: band.label, color: "var(--chart-period)", shape: "box" as const }] : []),
            { label: chosen ? `Other ${population.name}` : `One of ${population.count} ${population.name}`, color: others, shape: "dot" },
            ...(beyond.length > 0 ? [{ label: `Above ${print(drawTo)}`, color: others, shape: "ring" as const }] : []),
          ]}
        />
      }
      notes={figureNotes(
        notes,
        `${values.length} of ${population.count} ${population.name} have a value${missing > 0 ? `, ${missing} ${missing === 1 ? "has" : "have"} none` : ""}. Height only keeps the dots apart. Civica calculated the median${placeless.length > 0 ? " from all of them" : ""}.`,
        powers && "Each step along the axis is ten times the one before.",
        placeless.length > 0 && `Not drawn, because ${placeless.length === 1 ? "its figure rounds" : "their figures round"} to zero, which has no place on this scale: ${joinWords(placeless.map(({ name }) => name))}.`,
        beyond.length > 0 && `Open ${beyond.length === 1 ? "dot" : "dots"} at the end of the axis, above ${print(drawTo)}: ${joinWords(beyond.map(({ name, value }) => `${name} ${print(value)}`))}.`,
      )}
      table={
        table ?? {
          columns: [{ label: "Country" }, { label: measure, numeric: true }],
          rows: summary.sorted.map(({ key, name, value }) => ({ id: key, cells: [name, print(value)] })),
        }
      }
      marks={sorted.map(({ key, name, value }) => ({ id: key, title: name, rows: [{ label: measure, value: print(value) }] }))}
      startAt={selected}
    >
      <Plot
        height={wide.height}
        heightNarrow={narrow.height}
        x={{ scale, title: measure, grid: true }}
        spans={band ? [{ kind: "period", from: scale(band.from), to: scale(band.to) }] : undefined}
        labels={layouts.map(([name, { names }]) => (
          <span key={name} className="chart-layer" data-layouts={name}>
            {names.map(({ key, at, y, dx, align, label, strong }) => (
              <PlotLabel key={key} x={at} y={y} dx={dx} align={align}>{strong ? <strong>{label}</strong> : label}</PlotLabel>
            ))}
            <PlotLabel x={middle} y={100} dx={middle > 60 ? -6 : 6} dy={-LINE / 2} align={middle > 60 ? "end" : "start"} soft>Median {print(median)}</PlotLabel>
          </span>
        ))}
      >
        {layouts.map(([name, { names, dot, under }]) => (
          <g key={name} className="chart-layer" data-layouts={name}>
            <RuleLine axis="x" at={middle} from={under} />
            {names.map(({ key, at, pointer }) => (
              <line key={key} className={key === selected ? "chart-pointer chart-pointer--here" : "chart-pointer"} x1={`${at}%`} x2={`${at}%`} y1={`${pointer}%`} y2={`${dot(key)}%`} />
            ))}
          </g>
        ))}
        {/* In one order whatever the measure, so that each dot can travel to its next place. */}
        {[...sorted.filter((item) => item !== chosen).sort((a, b) => (a.key < b.key ? -1 : 1)), ...(chosen ? [chosen] : [])].map(({ key, value }) => (
          <PlotDot key={key} x={x(value)} y={wide.dot(key)} yNarrow={narrow.dot(key)} r={key === selected ? radius + HERE : radius} rNarrow={sizes.narrow === radius ? undefined : key === selected ? sizes.narrow + HERE : sizes.narrow} color={key === selected ? CHART_SELECTED : others} mark={key} at={key === selected ? 1 : Math.abs(x(value) - middle) / 100} hollow={isBeyond(value)} />
        ))}
      </Plot>
    </ChartFigure>
  );
}

/** A domain needs two ends even when every value is the same. */
const spread = (low: number, high: number): [number, number] => (low === high ? [low - 1, high + 1] : [low, high]);
