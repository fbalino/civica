"use client";

import { useState, type CSSProperties } from "react";

import { CHART_CONTEXT, needsEdge } from "@/lib/charts/palette";
import type { Tick } from "@/lib/charts/scales";
import { ChartReadout } from "../ChartReadout";
import { Legend } from "../Legend";
import { PlotDot, PlotLabel } from "../marks";
import { Plot } from "../Plot";
import { HEIGHT, nameLayers, PLANE_LAYOUTS, RADIUS } from "./name-layers";
import { Select } from "@/components/editorial/Field";

/** A party whose position can be drawn, with everything a reader sees of it already in words. */
export interface PlacedParty {
  id: string;
  name: string;
  /** Country key. */
  country: string;
  color: string;
  /** Radius in pixels while its country is the one being read. */
  r: number;
  /** Plot units. */
  x: number;
  y: number;
  /** Position on each axis and the year it was coded for. */
  values: readonly [x: string, y: string, codedYear: string];
}

interface PlaneAxis {
  ticks: readonly Tick[];
  title: string;
  label: string;
}

export interface PartyPlaneProps {
  label: string;
  parties: readonly PlacedParty[];
  /** In alphabetical order, each with the parties it has that are not drawn. */
  countries: readonly { key: string; name: string; leftOut: string; /** What its parties show, in a sentence. */ finding?: string }[];
  initialCountry: string;
  x: PlaneAxis;
  y: PlaneAxis;
  onLoad?: boolean;
}

/** The part of `PartyScatter` that changes with the chosen country. */
export function PartyPlane({ label, parties, countries, initialCountry, x, y, onLoad }: PartyPlaneProps) {
  const [country, setCountry] = useState(initialCountry);
  const { name: countryName = country, leftOut = "", finding } = countries.find(({ key }) => key === country) ?? {};
  const chosen = parties.filter((party) => party.country === country);
  const others = parties.filter((party) => party.country !== country);
  const layers = nameLayers(chosen.map((party) => ({ key: party.id, label: `${party.name}, ${party.values[2]}`, x: party.x, y: party.y, r: party.r })));
  const nameOf = new Map(countries.map(({ key, name }) => [key, name]));
  const axisNames = [x.label, y.label, "Coded for"];
  const byLabel = new Map(chosen.map((party) => [`${party.name}, ${party.values[2]}`, party]));
  // A country whose every position is left out can still be asked for, and says why.
  const drawable = new Set(parties.map((party) => party.country));
  const option = ({ key, name }: { key: string; name: string }) => <option key={key} value={key}>{name}</option>;
  const empty = countries.filter(({ key }) => !drawable.has(key));
  return (
    <>
      <div className="chart-scatter__controls">
        <Select inline label="Country" value={country} onValueChange={setCountry}>
          {countries.filter(({ key }) => drawable.has(key)).map(option)}
          {empty.length > 0 ? <optgroup label="No position to draw">{empty.map(option)}</optgroup> : null}
        </Select>
        <Legend items={[{ label: "Parties of other countries", color: CHART_CONTEXT, shape: "dot", value: others.length }]} />
      </div>
      {finding ? <p className="chart-scatter__finding" role="status">{finding}</p> : null}
      <ChartReadout
        label={label}
        onLoad={onLoad}
        marks={[...chosen, ...others].map((party) => ({
          id: party.id,
          title: `${party.name}, ${nameOf.get(party.country)}`,
          rows: axisNames.map((axis, i) => ({ label: axis, value: party.values[i] })),
        }))}
      >
        <Plot
          height={HEIGHT}
          x={{ scale: x, title: x.title, grid: true }}
          y={{ scale: y, title: y.title }}
          labels={PLANE_LAYOUTS.map((name) => (
            <span key={name} className="chart-layer" data-layouts={name}>
              {layers[name].labels.map(({ key, label: words, x: left, y: top, dx, dy, align }) => (
                <PlotLabel key={key} x={left} y={top} dx={dx} dy={dy} align={align}>{words}</PlotLabel>
              ))}
            </span>
          ))}
        >
          {others.map((party) => <PlotDot key={party.id} x={party.x} y={party.y} r={RADIUS.other} color={CHART_CONTEXT} mark={party.id} />)}
          {chosen.map((party) => <PlotDot key={party.id} x={party.x} y={party.y} r={party.r} color={party.color} mark={party.id} at={1} />)}
        </Plot>
        {PLANE_LAYOUTS.map((name) =>
          layers[name].key.length > 0 ? (
            <ol key={name} className="chart-layer chart-scatter__key" data-layouts={name} aria-hidden="true">
              {layers[name].key.map((words) => {
                const color = byLabel.get(words)?.color;
                return (
                  <li key={words}>
                    <span className="chart-key" data-shape="dot" data-edge={needsEdge(color) ? "" : undefined} style={{ "--chart-mark": color } as CSSProperties} /> {words}
                  </li>
                );
              })}
            </ol>
          ) : null,
        )}
      </ChartReadout>
      {chosen.length === 0 || leftOut ? (
        <div className="chart-figure__notes" role={finding ? undefined : "status"}>
          {chosen.length === 0 ? <p>No party of {countryName} has a position that can be drawn.</p> : null}
          {leftOut ? <p>Not drawn for {countryName}. {leftOut}.</p> : null}
        </div>
      ) : null}
    </>
  );
}
