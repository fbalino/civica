import type { CSSProperties } from "react";
import Link from "next/link";

import { ChartFigure, Legend, Plot, PlotBar, PlotLabel, RowPlot } from "@/components/charts";
import {
  areaLayout,
  assignColors,
  attributeSeats,
  CHART_NEUTRAL,
  CHART_PARTY,
  estimateTextWidth,
  formatChartValue,
  hemicycleLayout,
  LAYOUT_WIDTH,
  linearScale,
} from "@/lib/charts";
import { absoluteMajorityThreshold } from "@/lib/legislatures/majority";
import { UNATTRIBUTED_SEAT_LABEL } from "@/lib/legislatures/seat-attribution";
import coverage from "@/lib/provenance/domain-coverage.generated.json";
import { DATA, FactbookSource } from "./data";

const share = (part: number, whole: number) => formatChartValue((part / whole) * 100, { digits: 1, unit: "%" });

/** The invented chamber the design system uses. Four of its seats have no reported party. */
const chamber = {
  total: 150,
  parties: [
    { id: "civic-alliance", name: "Civic Alliance", seats: 46 },
    { id: "national-union", name: "National Union", seats: 38 },
    { id: "green-list", name: "Green List", seats: 25 },
    { id: "liberal-forum", name: "Liberal Forum", seats: 22 },
    { id: "independents", name: "Independents", seats: 15 },
  ],
};
const majority = absoluteMajorityThreshold(chamber.total) ?? chamber.total;
const unreported = chamber.total - chamber.parties.reduce((sum, { seats }) => sum + seats, 0);
const partyColors = assignColors(chamber.parties.map(({ id }) => id), { slots: CHART_PARTY });
const partyMarks = chamber.parties.map(({ id, name, seats }) => ({
  id,
  title: name,
  rows: [{ label: "Seats", value: String(seats) }, { label: "Share", value: share(seats, chamber.total) }],
}));
const partyTable = {
  columns: [{ label: "Party" }, { label: "Seats", numeric: true }, { label: "Share", numeric: true }],
  rows: [...chamber.parties, { id: "none", name: UNATTRIBUTED_SEAT_LABEL, seats: unreported }].map(({ id, name, seats }) => ({
    id,
    cells: [name, seats, share(seats, chamber.total)],
  })),
};
const partyLegend = (
  <Legend
    items={[
      ...chamber.parties.map(({ id, name, seats }) => ({ label: name, color: partyColors.colorOf(id), value: seats })),
      { label: UNATTRIBUTED_SEAT_LABEL, color: "var(--chart-axis)", shape: "ring" as const, value: unreported },
    ]}
  />
);
const chamberSource = "An invented chamber, to show the form. It is no country’s parliament.";

function HemicycleSpecimen() {
  const layout = hemicycleLayout(chamber.total);
  const { seats } = attributeSeats(
    chamber.total,
    chamber.parties.map((party) => ({ ...party, color: partyColors.colorOf(party.id) })),
  );
  return (
    <ChartFigure
      title="Example: the largest party holds 46 seats and needs 76"
      description="A chamber of 150 seats. Parties are placed by size, not by ideology. The line marks an absolute majority."
      source={chamberSource}
      legend={partyLegend}
      table={partyTable}
      marks={partyMarks}
      dimOthers
    >
      <div className="chart-gallery__chamber">
        <svg className="chart-chamber" viewBox={`0 0 ${layout.width} ${layout.height}`} aria-hidden="true" focusable="false">
          {layout.seats.map(({ x, y }, i) => {
            const seat = seats[i];
            return seat.kind === "party" ? (
              <circle key={i} className="chart-seat" cx={x} cy={y} r={layout.seatRadius} style={{ "--chart-mark": seat.color } as CSSProperties} data-mark={seat.id} />
            ) : (
              <circle key={i} className="chart-seat--open" cx={x} cy={y} r={layout.seatRadius - 0.05} />
            );
          })}
          <path className="chart-majority" d={layout.majority?.d} />
        </svg>
      </div>
      <p className="chart-gallery__center">{majority} seats for a majority</p>
    </ChartFigure>
  );
}

function SeatBarSpecimen() {
  const x = linearScale({ domain: [0, chamber.total], ticks: [0, 50, 100, 150] });
  const segments = chamber.parties.map((party, i) => {
    const before = chamber.parties.slice(0, i).reduce((sum, { seats }) => sum + seats, 0);
    return { ...party, from: x(before), to: x(before + party.seats) };
  });
  return (
    <ChartFigure
      title="Example: no party reaches a majority alone"
      description="The same 150 seats as one bar, on a scale of the whole chamber."
      source={chamberSource}
      legend={partyLegend}
      table={partyTable}
      marks={partyMarks}
      dimOthers
    >
      <Plot height={28} x={{ scale: x, title: "Seats" }} rules={[{ axis: "x", at: x(majority), label: `${majority} for a majority` }]}>
        {segments.map(({ id, from, to }) => <PlotBar key={id} x0={from} x1={to} color={partyColors.colorOf(id)} mark={id} />)}
        <PlotBar x0={x(chamber.total - unreported)} x1={100} y0={4} y1={96} look="outline" />
      </Plot>
    </ChartFigure>
  );
}

function CoverageSpecimen() {
  const total = coverage.scope.eligibleJurisdictions;
  const x = linearScale({ domain: [0, total], ticks: [0, 50, 100, 150, total] });
  const rows = [...coverage.domains].sort((a, b) => a.jurisdictionsCovered - b.jurisdictionsCovered);
  return (
    <ChartFigure
      title="Bills are on record for few countries"
      description={`How many of ${total} sovereign states have at least one record, by kind of record. The open part of a bar is what is missing.`}
      source={<>Source: <Link href="/methodology/source-coverage">Civica Atlas source coverage report</Link>.</>}
      table={{
        columns: [{ label: "Records" }, { label: "States covered", numeric: true }, { label: "Missing", numeric: true }],
        rows: rows.map(({ id, label, jurisdictionsCovered }) => ({ id, cells: [label, jurisdictionsCovered, total - jurisdictionsCovered] })),
      }}
    >
      <RowPlot
        x={{ scale: x, title: "Sovereign states", grid: false }}
        rows={rows.map(({ id, label, jurisdictionsCovered }) => ({
          id,
          label,
          value: `${jurisdictionsCovered} of ${total}`,
          marks: (
            <>
              <PlotBar x0={0} x1={100} thickness={12} look="outline" />
              <PlotBar x0={0} x1={x(jurisdictionsCovered)} thickness={12} />
            </>
          ),
        }))}
      />
    </ChartFigure>
  );
}

function AreaSpecimen() {
  const height = 300;
  const tiles = areaLayout(DATA.southAmerica.map(({ slug, area }) => ({ key: slug, value: area })), LAYOUT_WIDTH.wide / height);
  const byKey = new Map(DATA.southAmerica.map((row) => [row.slug, row]));
  const total = DATA.southAmerica.reduce((sum, { area }) => sum + area, 0);
  const fits = (label: string, tile: (typeof tiles)[number], width: number) =>
    estimateTextWidth(label) + 16 <= ((tile.x1 - tile.x0) / 100) * width && ((tile.y1 - tile.y0) / 100) * height >= 24;
  return (
    <ChartFigure
      title="Brazil covers almost half of the continent’s twelve states"
      description="Total area of each country, drawn to scale by surface."
      source={FactbookSource}
      notes={<p>Small tiles are not named in the drawing; point at one, or open the table.</p>}
      table={{
        columns: [{ label: "Country" }, { label: "Total area, km²", numeric: true }, { label: "Share (Civica calculation)", numeric: true }],
        rows: tiles.map(({ key }) => {
          const row = byKey.get(key);
          return { id: key, cells: [row?.name, formatChartValue(row?.area ?? 0), share(row?.area ?? 0, total)] };
        }),
      }}
      marks={tiles.map(({ key }) => {
        const row = byKey.get(key);
        return {
          id: key,
          title: row?.name ?? key,
          rows: [{ label: "Total area", value: formatChartValue(row?.area ?? 0, { unit: "km²" }) }, { label: "Share", value: share(row?.area ?? 0, total) }],
        };
      })}
    >
      <Plot
        height={height}
        labels={tiles.map((tile) => {
          const name = byKey.get(tile.key)?.name ?? tile.key;
          if (!fits(name, tile, LAYOUT_WIDTH.wide)) return null;
          return (
            <PlotLabel key={tile.key} x={tile.x0} y={tile.y0} dx={8} dy={14} align="start" onFill={CHART_NEUTRAL} wideOnly={!fits(name, tile, LAYOUT_WIDTH.narrow)}>
              {name}
            </PlotLabel>
          );
        })}
      >
        {tiles.map(({ key, x0, x1, y0, y1 }) => <PlotBar key={key} x0={x0} x1={x1} y0={y0} y1={y1} color={CHART_NEUTRAL} mark={key} />)}
      </Plot>
    </ChartFigure>
  );
}

export function PartsSpecimens() {
  return (
    <>
      <HemicycleSpecimen />
      <SeatBarSpecimen />
      <AreaSpecimen />
      <CoverageSpecimen />
    </>
  );
}
