"use client";

import { useId, useState } from "react";

import { ChartFigure, Legend, Plot, PlotDot, PlotLabel } from "@/components/charts";
import { CHART_CONTEXT, CHART_SELECTED, formatChartValue, LAYOUT_WIDTH, linearScale, placeLabels, type LinearScale, type PlacedLabel, type ValueFormat } from "@/lib/charts";
import { figureNotes, tickFormat, type FigureText } from "./figure";
import { EARLIEST_CODED_YEAR, exclusionText, partyPositions, type CodedParty, type PartyPosition } from "./party-positions";

export interface PartyAxis {
  /** The variable, with its ends in words: "Economic position, −4 left to 4 right". */
  title: string;
  /** Short name for the readout and the table. */
  label: string;
  /** The full published range. It is never cropped to a country. */
  domain: readonly [number, number];
  ticks: readonly number[];
  format?: ValueFormat;
}

export interface PartyScatterProps extends FigureText {
  /** The title must hold for every country, because readers can change it. */
  parties: readonly PartyPosition[];
  x: PartyAxis;
  y: PartyAxis;
  /** Country shown first, by key. Readers can pick another. */
  initialCountry: string;
  earliestYear?: number;
}

const HEIGHT = 380;
const RADIUS = { chosen: 6, other: 2.5 };

const labelOf = ({ name, position }: CodedParty) => `${name}, ${position.codedYear}`;

/**
 * Coded party positions, read one country at a time. The chosen country's
 * parties are named with the year they were coded; every other party stays as a
 * small dot for context. Parties that cannot be placed honestly are left out
 * and listed.
 */
export function PartyScatter({ parties, x: xAxis, y: yAxis, initialCountry, earliestYear = EARLIEST_CODED_YEAR, notes, ...text }: PartyScatterProps) {
  const pickerId = useId();
  const [country, setCountry] = useState(initialCountry);
  const { drawn, excluded } = partyPositions(parties, earliestYear);
  const countries = [...new Map(parties.map((party) => [party.country.key, party.country.name]))].sort((a, b) => (a[1] < b[1] ? -1 : 1));
  const countryName = countries.find(([key]) => key === country)?.[1] ?? country;

  const x = linearScale({ ...xAxis, format: tickFormat(xAxis.format) });
  const y = linearScale({ ...yAxis, format: tickFormat(yAxis.format), axis: "y" });
  const place = (scale: LinearScale, value: number) => Math.max(0, Math.min(100, scale(value)));
  const at = ({ position }: CodedParty) => ({ x: place(x, position.x), y: place(y, position.y) });
  const inCountry = (party: PartyPosition) => party.country.key === country;
  const chosen = drawn.filter(inCountry);
  const others = drawn.filter((party) => !inCountry(party));
  const ordered = [...chosen, ...others];
  const layers = nameLayers(chosen.map((party) => ({ key: party.id, label: labelOf(party), ...at(party) })), others.map(at));
  const leftOut = excluded.filter(({ party }) => inCountry(party));
  const reading = (party: CodedParty) => [
    { label: xAxis.label, value: formatChartValue(party.position.x, xAxis.format) },
    { label: yAxis.label, value: formatChartValue(party.position.y, yAxis.format) },
    { label: "Coded for", value: String(party.position.codedYear) },
  ];
  return (
    <ChartFigure
      {...text}
      legend={
        <div className="chart-scatter__controls">
          <label htmlFor={pickerId}>Country</label>
          <select id={pickerId} className="cv-select" value={country} onChange={(event) => setCountry(event.target.value)}>
            {countries.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
          <Legend
            items={[
              { label: `Parties of ${countryName}`, color: CHART_SELECTED, shape: "dot", value: chosen.length },
              { label: "Parties elsewhere", color: CHART_CONTEXT, shape: "dot", value: others.length },
            ]}
          />
        </div>
      }
      notes={figureNotes(
        notes,
        chosen.length === 0 && `No party of ${countryName} has a position that can be drawn.`,
        leftOut.length > 0 && `Not drawn for ${countryName}. ${leftOut.map((entry) => `${entry.party.name}: ${exclusionText(entry)}`).join("; ")}.`,
        excluded.length > 0 && `${excluded.length} of ${drawn.length + excluded.length} parties ${excluded.length === 1 ? "is" : "are"} left out: positions coded before ${earliestYear}, records shared by several parties, and parties with no coded position. The table gives the reason for each.`,
      )}
      table={{
        columns: [{ label: "Party" }, { label: "Country" }, { label: xAxis.label, numeric: true }, { label: yAxis.label, numeric: true }, { label: "Coded for", numeric: true }, { label: "In the chart" }],
        rows: [
          ...ordered.map((party) => ({ id: party.id, cells: [party.name, party.country.name, ...reading(party).map(({ value }) => value), "Yes"] })),
          ...excluded.map((entry) => ({
            id: entry.party.id,
            cells: [entry.party.name, entry.party.country.name, "", "", entry.party.position?.codedYear ?? "", `No, ${exclusionText(entry)}`],
          })),
        ],
      }}
      marks={ordered.map((party) => ({ id: party.id, title: `${party.name}, ${party.country.name}`, rows: reading(party) }))}
    >
      <div>
        <Plot
          height={HEIGHT}
          x={{ scale: x, title: xAxis.title, grid: true }}
          y={{ scale: y, title: yAxis.title }}
          labels={LAYOUTS.map((name) => (
            <span key={name} className="chart-layer" data-layouts={name}>
              {layers[name].labels.map(({ key, label, x: left, y: top, dx, dy, align }) => (
                <PlotLabel key={key} x={left} y={top} dx={dx} dy={dy} align={align}>{label}</PlotLabel>
              ))}
            </span>
          ))}
        >
          {others.map((party) => <PlotDot key={party.id} {...at(party)} r={RADIUS.other} color={CHART_CONTEXT} mark={party.id} />)}
          {chosen.map((party) => <PlotDot key={party.id} {...at(party)} r={RADIUS.chosen} color={CHART_SELECTED} mark={party.id} />)}
        </Plot>
        {LAYOUTS.map((name) =>
          layers[name].key.length > 0 ? (
            <ol key={name} className="chart-layer chart-scatter__key" data-layouts={name} aria-hidden="true">
              {layers[name].key.map((label) => <li key={label}>{label}</li>)}
            </ol>
          ) : null,
        )}
      </div>
    </ChartFigure>
  );
}

const LAYOUTS = ["roomy", "wide", "narrow"] as const;
type Layout = (typeof LAYOUTS)[number];

/** Room the y axis takes, with its longest usual tick ("0.75"). */
const GUTTER = 48;

type Spot = { x: number; y: number };
type Named = Spot & { key: string; label: string };

interface NameLayer {
  labels: readonly PlacedLabel[];
  /** Names of the numbered dots, in number order. */
  key: readonly string[];
}

/** Names and numbers for one plot width, none of them over a dot or another label. */
function layerFor(layout: Layout, targets: readonly Named[], others: readonly Spot[]): NameLayer {
  // placeLabels knows two widths. A plot this much wider is one with that much less gutter.
  const gutter = layout === "roomy" ? GUTTER - (LAYOUT_WIDTH.roomy - LAYOUT_WIDTH.wide) : GUTTER;
  const obstacles = others.map((spot) => ({ ...spot, r: RADIUS.other }));
  const place = (order: readonly Named[]) =>
    placeLabels(order.map((target) => ({ ...target, r: RADIUS.chosen })), { height: HEIGHT, gutter, obstacles }).placed.filter(
      ({ wideOnly }) => layout !== "narrow" || !wideOnly,
    );
  const byX = [...targets].sort((a, b) => a.x - b.x || a.y - b.y);
  const byY = [...targets].sort((a, b) => a.y - b.y);
  // Earlier labels take the free space, so another order can fit more of them.
  const orders = [targets, byX, [...byX].reverse(), byY, [...byY].reverse()];
  const fitting = orders.map((order) => ({ order, held: new Set(place(order).map(({ key }) => key)) }));
  const { order, held } = fitting.reduce((best, next) => (next.held.size > best.held.size ? next : best));
  for (;;) {
    const numbered = byX.filter(({ key }) => !held.has(key));
    const labels = place([...order.filter(({ key }) => held.has(key)), ...numbered.map((target, i) => ({ ...target, label: String(i + 1) }))]);
    // A number can take the place of a name. Then that party gets a number too.
    const lost = [...held].filter((key) => !labels.some((label) => label.key === key));
    if (lost.length === 0) return { labels, key: numbered.map(({ label }) => label) };
    for (const key of lost) held.delete(key);
  }
}

/**
 * A name beside every dot that has room for one. The rest are numbered from
 * left to right and named in a list under the plot, so that no party is left
 * without its name on a phone.
 */
export function nameLayers(targets: readonly Named[], others: readonly Spot[] = []): Record<Layout, NameLayer> {
  const [roomy, wide, narrow] = LAYOUTS.map((layout) => layerFor(layout, targets, others));
  // What fits a plot still fits a wider one.
  return { roomy: wide.key.length < roomy.key.length ? wide : roomy, wide, narrow };
}
