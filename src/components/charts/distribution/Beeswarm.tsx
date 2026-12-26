import type { CSSProperties } from "react";

import { ChartFigure, Legend, Plot, PlotDot, PlotLabel, type FigureText, type LegendItem } from "@/components/charts";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { Grid, RuleLine } from "../Axis";
import {
  beeswarm,
  CHART_DIVERGING,
  CHART_SELECTED,
  CHART_SEQUENTIAL,
  CHART_TEXT,
  CONTINENT_ORDER,
  continentColor,
  divergingGradient,
  divergingReach,
  formatChartValue,
  LAYOUT_WIDTH,
  joinWords,
  linearScale,
  logScale,
  rampPaint,
  round2,
  stackLabels,
  tickLayouts,
  type ChartRamp,
  type RampPaint,
  type StackedLabel,
  type Swarm,
  type ValueFormat,
  type ValueLabel,
} from "@/lib/charts";
import { figureNotes } from "./figure";
import { extremeText, summarize, type CountryValue } from "./summary";

export type BeeswarmColorBy = "value" | "group";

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
  /** Value color ramp: sequential (one direction) or diverging (around `center`). */
  ramp?: ChartRamp;
  /** Middle value for a diverging ramp, usually 0. Setting this defaults `ramp` to `"diverging"`. */
  center?: number;
  /** Whether dots take the value ramp (default) or each country's `group` (e.g. continent). */
  colorBy?: BeeswarmColorBy;
  /** When supplied alongside grouped values, shows a small Value / group toggle beside the legend. */
  onColorByChange?: (next: BeeswarmColorBy) => void;
  /** Label for the group option in the toggle, such as "Continent". */
  groupLabel?: string;
}

const LINE = CHART_TEXT.line;
/** How much larger the country the figure is about is, in pixels. */
const HERE = 2.5;
/** On a phone the dots shrink, by quarters of a pixel and never under the smallest, until the drawing with its axis is about 320 pixels tall. */
const PHONE = { swarm: 225, largest: 3.25, smallest: 1.75, step: 0.25 } as const;
/** Between the names and the topmost dot, and between the lowest dot and the median's name. */
const CLEAR = 10;

interface Layout {
  height: number;
  /** Where the names end, in plot units. */
  under: number;
  /** Centre of each dot, in plot units of `height`. */
  dot: (key: string) => number;
  names: readonly (StackedLabel & { y: number; pointer: number })[];
}

/**
 * Every country as one dot, exactly at its value. Dots are colored along the
 * measure's ramp by default (or by continent when toggled). The selected
 * country is a larger dot on a colored line; it and both extremes are named
 * above the swarm, each with a line down to its dot.
 */
export function Beeswarm({
  measure,
  values,
  format,
  domain,
  ticks,
  powers = false,
  drawTo = Infinity,
  band,
  selected,
  population,
  table,
  radius = 4.5,
  ramp,
  center,
  colorBy = "value",
  onColorByChange,
  groupLabel = "Continent",
  notes,
  about,
  ...text
}: BeeswarmProps) {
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
  const swarmOf = (layout: "wide" | "narrow", r: number) => beeswarm(sorted.map(({ key, value }) => ({ key, at: x(value), r: key === selected ? r + HERE : r })), { width: LAYOUT_WIDTH[layout], first: selected });
  const fitted = () => {
    let r = radius;
    let swarm = swarmOf("narrow", r);
    while (swarm.height > PHONE.swarm && r > PHONE.smallest) {
      r = Math.max(PHONE.smallest, Math.min(PHONE.largest, r - PHONE.step));
      swarm = swarmOf("narrow", r);
    }
    return { r, swarm };
  };
  const small = fitted();
  const shrinks = small.r !== radius;
  const middle = x(median);
  const chosen = sorted.find(({ key }) => key === selected);
  const hasGroups = sorted.some(({ group }) => Boolean(group));
  const activeColorBy: BeeswarmColorBy = colorBy === "group" && hasGroups ? "group" : "value";
  const activeRamp: ChartRamp =
    ramp ?? (center !== undefined || (format?.signed && lowest[0].value < 0 && highest[0].value > 0) ? "diverging" : "sequential");
  const rampCenter = center ?? 0;
  const rampDomain = scale.domain;
  const rampReach = activeRamp === "diverging" ? divergingReach(sorted.map(({ value }) => value), rampDomain, rampCenter) : undefined;

  const dotPaint = (item: CountryValue): RampPaint => {
    if (item.key === selected) return { color: CHART_SELECTED };
    if (activeColorBy === "group") return { color: continentColor(item.group) };
    return rampPaint(Math.min(item.value, drawTo), { ramp: activeRamp, domain: rampDomain, powers, center: rampCenter, reach: rampReach });
  };

  // Present groups in canonical continent order, followed by any other named groups.
  const presentGroups = hasGroups
    ? [
        ...CONTINENT_ORDER.filter((name) => sorted.some(({ group }) => group === name)),
        ...[...new Set(sorted.flatMap(({ group }) => (group && !CONTINENT_ORDER.includes(group as (typeof CONTINENT_ORDER)[number]) ? [group] : [])))].sort(),
      ]
    : [];

  const lowData = lowest[0].value;
  const highData = beyond.length > 0 ? drawTo : highest[0].value;
  const lowDataLabel = print(lowData);
  const highDataLabel = beyond.length > 0 ? `${print(drawTo)}+` : print(highest[0].value);
  const rampSpan = highData - lowData;
  const rampZero = activeRamp === "diverging" && rampSpan > 0 && rampCenter > lowData && rampCenter < highData
    ? round2(((rampCenter - lowData) / rampSpan) * 100)
    : undefined;

  const legendItems: LegendItem[] = [
    ...(chosen ? [{ label: chosen.name, color: CHART_SELECTED, shape: "dot" as const }] : []),
    ...(band ? [{ label: band.label, color: "var(--chart-period)", shape: "box" as const }] : []),
    ...(activeColorBy === "group"
      ? presentGroups.map((name) => ({ label: name, color: continentColor(name), shape: "dot" as const }))
      : [
          activeRamp === "diverging"
            ? {
                rampFrom: lowDataLabel,
                label: highDataLabel,
                rampGradient: divergingGradient([lowData, highData], { center: rampCenter, reach: rampReach }),
                rampZero,
              }
            : {
                rampFrom: lowDataLabel,
                label: highDataLabel,
                ramp: CHART_SEQUENTIAL,
              },
        ]),
    ...(beyond.length > 0 ? [{ label: `Above ${print(drawTo)}`, color: activeRamp === "diverging" ? CHART_DIVERGING[4] : CHART_SEQUENTIAL[4], shape: "ring" as const }] : []),
  ];

  // The selected country is named once, and equal values have one end.
  const ends = (highest[0].value === lowest[0].value ? [lowest] : [lowest, highest]).filter((at) => at[0].key !== selected);
  const named: ValueLabel[] = [
    ...(chosen ? [{ key: chosen.key, at: x(chosen.value), label: `${chosen.name} ${print(chosen.value)}`, strong: true }] : []),
    ...ends.map((at) => ({ key: at[0].key, at: x(at[0].value), label: `${extremeText(at, print)}${isBeyond(at[0].value) && beyond.length > at.length ? `, and ${beyond.length - at.length} more` : ""}` })),
  ];
  // The median is named under the dots, where nothing else is.
  const below = LINE + CLEAR;
  const layout = ({ height: swarmHeight, y: places }: Swarm, width: number): Layout => {
    const { lines, labels } = stackLabels(named, width);
    const bandHeight = lines * LINE + CLEAR;
    const height = bandHeight + swarmHeight + below;
    const units = (pixels: number) => round2((pixels / height) * 100);
    return {
      height,
      under: units(lines * LINE),
      dot: (key) => units(bandHeight + ((places.get(key) as number) / 100) * swarmHeight),
      names: labels.map((label) => {
        const top = (lines - 1 - label.line) * LINE;
        return { ...label, y: units(top + LINE / 2), pointer: units(top + LINE) };
      }),
    };
  };
  const wide = layout(swarmOf("wide", radius), LAYOUT_WIDTH.wide);
  const narrow = layout(small.swarm, LAYOUT_WIDTH.narrow);
  const layouts = [["wide roomy", wide], ["narrow", narrow]] as const;
  const grid = tickLayouts(scale.ticks);
  const missing = population.count - values.length;
  const medianAlign = middle > 60 ? "end" : "start";
  const medianDx = medianAlign === "end" ? -6 : 6;
  return (
    <ChartFigure
      {...text}
      dimOthers
      legend={
        <Legend
          items={legendItems}
          controls={
            hasGroups && onColorByChange ? (
              <SegmentedControl
                ariaLabel="Color dots by"
                value={activeColorBy}
                options={[
                  { value: "value", label: "By value" },
                  { value: "group", label: `By ${groupLabel.toLowerCase()}` },
                ]}
                onChange={onColorByChange}
              />
            ) : undefined
          }
        />
      }
      notes={figureNotes(
        notes,
        `${values.length} of ${population.count} ${population.name} have a value${missing > 0 ? `, ${missing} ${missing === 1 ? "has" : "have"} none` : ""}.`,
        powers && "Each step along the axis is ten times the one before.",
        placeless.length > 0 && `Not drawn, because ${placeless.length === 1 ? "its figure rounds" : "their figures round"} to zero, which has no place on this scale: ${joinWords(placeless.map(({ name }) => name))}.`,
        beyond.length > 0 && `Open ${beyond.length === 1 ? "dot" : "dots"} at the end of the axis, above ${print(drawTo)}: ${joinWords(beyond.map(({ name, value }) => `${name} ${print(value)}`))}.`,
      )}
      about={figureNotes(
        about,
        `Height only keeps the dots apart. Civica calculated the median${placeless.length > 0 ? " from all of them" : ""}.`,
      )}
      table={
        table ?? {
          columns: [{ label: "Country" }, { label: measure, numeric: true }],
          rows: summary.sorted.map(({ key, name, value }) => ({ id: key, cells: [name, print(value)] })),
        }
      }
      marks={sorted.map(({ key, name, value, group }) => ({
        id: key,
        title: name,
        rows: [
          { label: measure, value: print(value) },
          ...(group ? [{ label: groupLabel, value: group }] : []),
        ],
      }))}
      startAt={selected}
    >
      <Plot
        height={wide.height}
        heightNarrow={narrow.height}
        x={{ scale, title: measure }}
        spans={band ? [{ kind: "period", from: scale(band.from), to: scale(band.to) }] : undefined}
        labels={layouts.map(([name, { names }]) => (
          <span key={name} className="chart-layer" data-layouts={name}>
            {names.map(({ key, at, y, dx, align, label, strong }) => (
              <PlotLabel key={key} x={at} y={y} dx={dx} align={align}>{strong ? <strong>{label}</strong> : label}</PlotLabel>
            ))}
            <PlotLabel x={middle} y={100} dx={medianDx} dy={-LINE / 2} align={medianAlign} ground="page" soft>Median {print(median)}</PlotLabel>
          </span>
        ))}
      >
        {layouts.map(([name, { names, dot, under }]) => (
          <g key={name} className="chart-layer" data-layouts={name}>
            {/* Under the names, so that no line runs through a word. */}
            <Grid axis="x" scale={scale} layouts={grid} from={under} />
            <RuleLine axis="x" at={middle} from={under} />
            {names.map(({ key, at, pointer }) => (
              <line key={key} className={key === selected ? "chart-pointer chart-pointer--here" : "chart-pointer"} x1={`${at}%`} x2={`${at}%`} y1={`${pointer}%`} y2={`${dot(key)}%`} />
            ))}
          </g>
        ))}
        {/* The phone size is said once for all dots. They keep one order whatever the measure, so that each can travel to its next place. */}
        <g
          data-shrinks={shrinks ? "" : undefined}
          data-has-selected={chosen ? "" : undefined}
          style={shrinks ? ({ "--chart-r-narrow": `${small.r}px` } as CSSProperties) : undefined}
        >
          {[...sorted.filter((item) => item !== chosen).sort((a, b) => (a.key < b.key ? -1 : 1)), ...(chosen ? [chosen] : [])].map((item) => (
            <PlotDot
              key={item.key}
              x={x(item.value)}
              y={wide.dot(item.key)}
              yNarrow={narrow.dot(item.key)}
              r={item.key === selected ? radius + HERE : radius}
              rNarrow={shrinks && item.key === selected ? small.r + HERE : undefined}
              paint={dotPaint(item)}
              mark={item.key}
              selected={item.key === selected}
              at={item.key === selected ? 1 : Math.abs(x(item.value) - middle) / 100}
              hollow={isBeyond(item.value)}
            />
          ))}
        </g>
      </Plot>
    </ChartFigure>
  );
}

/** A domain needs two ends even when every value is the same. */
const spread = (low: number, high: number): [number, number] => (low === high ? [low - 1, high + 1] : [low, high]);
