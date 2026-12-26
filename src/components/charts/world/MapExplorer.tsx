"use client";

import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { IntentLink } from "@/components/IntentLink";
import { useMemo, useRef, useState, type CSSProperties } from "react";

import { Button } from "@/components/editorial/Button";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { useInteractive } from "../interactive";
import { ChartKey } from "../Legend";
import { ReadoutRows } from "../ReadoutBubble";
import { ControlStrip } from "./ControlStrip";
import { useLayerChoice } from "./LayerChoice";
import { hasPlace, viewFor, WORLD_VIEWS, type WorldView } from "./layout";
import { MapStage, type MapFill, type MapGroup, type MapPlace } from "./MapStage";

export interface KeyEntry extends MapGroup {
  /** Countries in the group that belong to the total. */
  count: number;
  /** As in the publisher's classes: a round mark in the key. */
  round?: boolean;
}

export interface ExplorerLayer {
  id: string;
  /** Names the layer in the switch and over the key. */
  label?: string;
  /** What the map shows in this layer, for assistive technology. */
  title?: string;
  entries: readonly KeyEntry[];
  /** Entry id by ISO3 code. */
  groups: Readonly<Record<string, string>>;
}

export interface MapExplorerProps {
  label: string;
  /** In alphabetical order. */
  places: readonly MapPlace[];
  /** A switch is shown when there is more than one, inside a `LayerChoice`. */
  layers: readonly ExplorerLayer[];
  /** What the counts add up to, such as "Sovereign states". */
  totalLabel: string;
  defaultView?: WorldView;
  defaultSelected?: string;
  /** As on `WorldMap`. */
  compareAt?: string;
}

const VIEW_OPTIONS = WORLD_VIEWS.map(({ id, label }) => ({ value: id, label }));

const color = (fill: MapFill) => (fill === "land" ? "var(--world-land)" : fill);

/** A world map with its views, its key and a place to read one country. */
export function MapExplorer({ label, places, layers, totalLabel, defaultView = "world", defaultSelected, compareAt }: MapExplorerProps) {
  const interactive = useInteractive();
  const choice = useLayerChoice();
  const mapRef = useRef<HTMLDivElement>(null);
  const findRef = useRef<HTMLInputElement>(null);
  const options = useMemo(() => places.map(({ iso3, name, href }) => ({ slug: href?.split("/").at(-1) ?? iso3, iso3, name })), [places]);
  const [selected, setSelected] = useState<string | null>(defaultSelected ?? null);
  const [view, setView] = useState<WorldView>(defaultView);
  const [pinned, setPinned] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const layer = layers.find(({ id }) => id === choice?.layer) ?? layers[0];
  const { entries, groups, label: keyTitle } = layer;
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
        {choice && layers.length > 1 ? (
          <ControlStrip>
            <SegmentedControl
              value={layer.id}
              options={layers.map((each) => ({ value: each.id, label: each.label ?? each.id }))}
              onChange={choice.choose}
              ariaLabel="Color the map by"
            />
          </ControlStrip>
        ) : null}
      </div>
      <div ref={mapRef} className="world__map">
        <MapStage
          label={layer.title ?? label}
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
          <CountrySearchCombobox
            fieldRef={findRef}
            countries={options}
            placeholder="Find a country"
            ariaLabel="Find a country on the map"
            onSelect={({ iso3 }) => {
              if (!iso3) return;
              setSelected(iso3);
              setView(viewFor(iso3, view, mapRef.current?.clientWidth ?? 0));
            }}
          />
          {place ? (
            <Button
              variant="quiet"
              size="sm"
              aria-label={`Clear ${place.name}`}
              onClick={() => {
                setSelected(null);
                // The button leaves with what it cleared.
                findRef.current?.focus({ preventScroll: true });
              }}
            >
              Clear
            </Button>
          ) : null}
        </div>
        <div className="world-reading" role="status" style={{ "--world-rows": (places[0]?.rows.length ?? 0) + (places[0]?.facts?.length ?? 0) } as CSSProperties}>
          {place ? (
            <>
              <div className="world-reading__name">
                {band && swatch ? <KeySwatch {...swatch} /> : null}
                {place.href ? <IntentLink href={place.href}>{place.name}</IntentLink> : place.name}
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
            <p>Select a country on the map, or find it by name, to see its details.</p>
          ) : null}
        </div>
      </div>
      <div className="world__key">
        {keyTitle ? <div className="world-key__title">{keyTitle}</div> : null}
        <ul className="world-key">
          {entries.map(({ id, label: name, fill, round, count }, i) => (
            <li key={id} style={{ "--at": Math.round((i / entries.length) * 100) / 100 } as CSSProperties}>
              <button
                type="button"
                disabled={!interactive}
                aria-pressed={pinned === id}
                onClick={() => setPinned(pinned === id ? null : id)}
                onPointerEnter={(event) => event.pointerType === "mouse" && setPointed(id)}
                onPointerLeave={() => setPointed(null)}
              >
                <KeySwatch fill={fill} round={round} />
                <span className="world-key__name">{name}</span>
                <span className="world-key__count">{count}</span>
                <span
                  className="world-key__bar"
                  data-enter="grow"
                  data-shape={fill === "hatch" ? "hatch" : undefined}
                  style={{ "--chart-mark": color(fill), "--world-share": count / most } as CSSProperties}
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

/** The shapes of `ClassMark`: a hatched diamond is a gap, not a class. */
function KeySwatch({ fill, round }: { fill: MapFill | "quiet"; round?: boolean }) {
  const shape = fill === "hatch" ? "gap" : fill === "land" || fill === "quiet" ? "outlined" : round ? "dot" : "box";
  return <ChartKey shape={shape} color={fill === "quiet" ? "var(--world-quiet)" : color(fill)} />;
}
