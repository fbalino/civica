"use client";

import { useState, type ReactNode } from "react";

import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { ChartFigure } from "../ChartFigure";
import type { MapLayer } from "./layers";
import type { WorldView } from "./layout";
import { MapExplorer, type KeyEntry } from "./MapExplorer";
import { BOUNDARIES, MapNotes } from "./MapNotes";
import type { MapPlace } from "./MapStage";

export interface MapCountry {
  iso3: string;
  name: string;
  /** Its page, linked from the reading and the table. */
  href?: string;
  /** Coloured and listed, but left out of every count, as with Taiwan among sovereign states. */
  uncounted?: boolean;
}

export interface WorldMapProps {
  id?: string;
  title: string;
  headingLevel?: 2 | 3 | 4;
  description: ReactNode;
  /** Every country the map speaks about. The rest of the land is drawn plain. */
  countries: readonly MapCountry[];
  /** What the counted countries are, such as "Sovereign states". */
  scopeLabel: string;
  /** The first one is shown first, unless `defaultLayer` names another. */
  layers: readonly [MapLayer, ...MapLayer[]];
  defaultLayer?: string;
  defaultView?: WorldView;
  defaultSelected?: string;
  notes?: ReactNode;
  /** For pages that keep the layer or the selection in their address. */
  onLayerChange?(id: string): void;
  onSelect?(iso3: string | null): void;
}

const MISSING = "missing";

const classOf = (layer: MapLayer, iso3: string) => layer.classes.find(({ key }) => key === layer.values[iso3]);
const labelOf = (layer: MapLayer, iso3: string) => classOf(layer, iso3)?.label ?? layer.missingLabel ?? "No data";

/** The world by one publisher's classes at a time, with the counts of each and a table of every layer. */
export function WorldMap({
  id,
  title,
  headingLevel,
  description,
  countries,
  scopeLabel,
  layers,
  defaultLayer,
  defaultView,
  defaultSelected,
  notes,
  onLayerChange,
  onSelect,
}: WorldMapProps) {
  const [layerId, setLayerId] = useState(defaultLayer ?? layers[0].id);
  const [selected, setSelected] = useState<string | null>(defaultSelected ?? null);
  const layer = layers.find((candidate) => candidate.id === layerId) ?? layers[0];

  const sorted = [...countries].sort((a, b) => a.name.localeCompare(b.name, "en"));
  const counted = sorted.filter(({ uncounted }) => !uncounted);
  const count = (key: string | undefined) => counted.filter(({ iso3 }) => classOf(layer, iso3)?.key === key).length;
  const entries: KeyEntry[] = [
    ...layer.classes.map(({ key, label, color }) => ({ id: key, label, fill: color, count: count(key) })),
    ...(sorted.some(({ iso3 }) => !classOf(layer, iso3))
      ? [{ id: MISSING, label: layer.missingLabel ?? "No data", fill: "hatch", count: count(undefined) }]
      : []),
  ];
  const places: MapPlace[] = sorted.map(({ iso3, name, href, uncounted }) => ({
    iso3,
    name,
    href,
    group: classOf(layer, iso3)?.key ?? MISSING,
    rows: layers.map((each) => ({ label: each.subject, value: labelOf(each, iso3) })),
    note: uncounted ? "Not in the counts." : undefined,
  }));

  return (
    <ChartFigure
      id={id}
      title={title}
      headingLevel={headingLevel}
      description={description}
      source={<>{layer.source} {BOUNDARIES}</>}
      notes={<><MapNotes countries={countries} />{notes}</>}
      table={{
        columns: [{ label: "Country" }, ...layers.map(({ label }) => ({ label }))],
        rows: sorted.map(({ iso3, name, href }) => ({
          id: iso3,
          cells: [href ? <a key="name" href={href}>{name}</a> : name, ...layers.map((each) => labelOf(each, iso3))],
        })),
      }}
    >
      <MapExplorer
        label={title}
        places={places}
        entries={entries}
        totalLabel={scopeLabel}
        keyTitle={layer.label}
        defaultView={defaultView}
        selected={selected}
        onSelect={(iso3) => {
          setSelected(iso3);
          onSelect?.(iso3);
        }}
      >
        {layers.length > 1 ? (
          <SegmentedControl
            value={layer.id}
            options={layers.map((each) => ({ value: each.id, label: each.label }))}
            onChange={(next) => {
              setLayerId(next);
              onLayerChange?.(next);
            }}
            ariaLabel="Colour the map by"
          />
        ) : null}
      </MapExplorer>
    </ChartFigure>
  );
}
