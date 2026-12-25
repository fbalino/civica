"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";

import { Button } from "@/components/editorial/Button";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { useQueryChoice } from "@/hooks/useQueryChoice";
import { useInteractive } from "../interactive";
import { ReadoutRows } from "../ReadoutBubble";
import { ControlStrip } from "./ControlStrip";
import { hasPlace, WORLD_VIEWS, type WorldView } from "./layout";
import { MapStage, type MapFill, type MapGroup, type MapPlace } from "./MapStage";
import { Select } from "@/components/editorial/Field";

export interface KeyEntry extends MapGroup {
  /** Countries in the group that belong to the total. */
  count: number;
}

export interface ExplorerLayer {
  id: string;
  /** Names the layer in the switch and over the key. */
  label?: string;
  entries: readonly KeyEntry[];
  /** Entry id by ISO3 code. */
  groups: Readonly<Record<string, string>>;
}

export interface MapExplorerProps {
  label: string;
  /** In alphabetical order. */
  places: readonly MapPlace[];
  /** A switch is shown when there is more than one. */
  layers: readonly ExplorerLayer[];
  defaultLayer?: string;
  /** What the counts add up to, such as "Sovereign states". */
  totalLabel: string;
  defaultView?: WorldView;
  defaultSelected?: string;
  /** Query parameter that keeps the layer in the address. */
  layerParam?: string;
  /** As on `WorldMap`. */
  compareAt?: string;
}

const VIEW_OPTIONS = WORLD_VIEWS.map(({ id, label }) => ({ value: id, label }));

const colour = (fill: MapFill) => (fill === "land" ? "var(--world-land)" : fill);

/** A world map with its views, its key and a place to read one country. */
export function MapExplorer({ label, places, layers, defaultLayer, totalLabel, defaultView = "world", defaultSelected, layerParam, compareAt }: MapExplorerProps) {
  const interactive = useInteractive();
  const [layerId, setLayerId] = useQueryChoice(layerParam, layers.map(({ id }) => id), defaultLayer ?? layers[0].id);
  const [selected, setSelected] = useState<string | null>(defaultSelected ?? null);
  const [view, setView] = useState<WorldView>(defaultView);
  const [pinned, setPinned] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const { entries, groups, label: keyTitle } = layers.find(({ id }) => id === layerId) ?? layers[0];
  const isEntry = (id: string | null | undefined): id is string => entries.some((entry) => entry.id === id);
  const kept = isEntry(pinned) ? pinned : null;
  const isolated = isEntry(pointed) ? pointed : kept;
  const drawn = places.filter(({ iso3 }) => hasPlace(iso3));
  const place = places.find(({ iso3 }) => iso3 === selected);
  const most = Math.max(1, ...entries.map(({ count }) => count));
  const total = entries.reduce((sum, { count }) => sum + count, 0);
  const band = places.some(({ facts }) => facts);
  const swatch = place && entries.find((entry) => entry.id === groups[place.iso3]);

  return (
    <div className="world" data-interactive={interactive ? "" : undefined} data-band={band ? "" : undefined}>
      <div className="world__bar">
        <ControlStrip>
          <SegmentedControl value={view} options={VIEW_OPTIONS} onChange={setView} ariaLabel="Part of the world" />
        </ControlStrip>
        {layers.length > 1 ? (
          <ControlStrip>
            <SegmentedControl
              value={layerId}
              options={layers.map((each) => ({ value: each.id, label: each.label ?? each.id }))}
              onChange={setLayerId}
              ariaLabel="Colour the map by"
            />
          </ControlStrip>
        ) : null}
      </div>
      <div className="world__map">
        <MapStage
          label={label}
          places={drawn}
          groups={entries}
          groupOf={groups}
          view={view}
          isolated={isolated}
          selected={selected}
          onSelect={setSelected}
          interactive={interactive}
        />
      </div>
      <div className="world__reading">
        <div className="world-finder">
          <Select
            inline
            label="Find a country"
            value={selected ?? ""}
            options={[{ value: "", label: "None selected" }, ...places.map(({ iso3, name }) => ({ value: iso3, label: name }))]}
            onValueChange={(iso3) => {
              setSelected(iso3 || null);
              setView("world");
            }}
          />
        </div>
        <div className="world-reading" role="status" style={{ "--world-rows": (places[0]?.rows.length ?? 0) + (places[0]?.facts?.length ?? 0) } as CSSProperties}>
          {place ? (
            <>
              <div className="world-reading__name">
                {band && swatch ? <KeySwatch fill={swatch.fill} /> : null}
                {place.href ? <Link href={place.href}>{place.name}</Link> : place.name}
              </div>
              <ReadoutRows rows={[...place.rows, ...(place.facts ?? [])]} />
              {place.note ? <p>{place.note}</p> : null}
              {band && place.href ? (
                <div className="world-reading__actions">
                  <Button href={place.href} size="sm">Open {place.name}</Button>
                  {compareAt ? <Button href={`${compareAt}${place.href.split("/").at(-1)}`} size="sm" variant="secondary">Compare</Button> : null}
                </div>
              ) : null}
            </>
          ) : interactive ? (
            <p>Select a country on the map to read it here.</p>
          ) : null}
        </div>
      </div>
      <div className="world__key">
        {keyTitle ? <div className="world-key__title">{keyTitle}</div> : null}
        <ul className="world-key">
          {entries.map(({ id, label: name, fill, count }, i) => (
            <li key={id} style={{ "--at": Math.round((i / entries.length) * 100) / 100 } as CSSProperties}>
              <button
                type="button"
                disabled={!interactive}
                aria-pressed={pinned === id}
                onClick={() => setPinned(pinned === id ? null : id)}
                onPointerEnter={(event) => event.pointerType === "mouse" && setPointed(id)}
                onPointerLeave={() => setPointed(null)}
              >
                <KeySwatch fill={fill} />
                <span className="world-key__name">{name}</span>
                <span className="world-key__count">{count}</span>
                <span
                  className="world-key__bar"
                  data-enter="grow"
                  data-shape={fill === "hatch" ? "hatch" : undefined}
                  style={{ "--chart-mark": colour(fill), "--world-share": count / most } as CSSProperties}
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ul>
        <div className="world-key__total">
          <span>{totalLabel}</span>
          <span>{total}</span>
        </div>
        <div className="world-key__others"><KeySwatch fill="quiet" /> Territories and other land</div>
      </div>
    </div>
  );
}

function KeySwatch({ fill }: { fill: MapFill | "quiet" }) {
  const shape = fill === "hatch" ? "hatch" : fill === "land" || fill === "quiet" ? "outlined" : "box";
  return (
    <span
      className="chart-key"
      data-shape={shape}
      style={{ "--chart-mark": fill === "quiet" ? "var(--world-quiet)" : colour(fill) } as CSSProperties}
      aria-hidden="true"
    />
  );
}
