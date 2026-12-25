"use client";

import Link from "next/link";
import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { useInteractive } from "../interactive";
import { ReadoutRows } from "../ReadoutBubble";
import { useHiddenEdges } from "./edges";
import { hasPlace, WORLD_VIEWS, type WorldView } from "./layout";
import { MapStage, type MapFill, type MapGroup, type MapPlace } from "./MapStage";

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
  /** Entry the map opens on where it is wider than the screen. */
  focus?: string;
  defaultSelected?: string;
  onLayerChange?(id: string): void;
  onSelect?(iso3: string | null): void;
}

const VIEW_OPTIONS = WORLD_VIEWS.map(({ id, label }) => ({ value: id, label }));

const colour = (fill: MapFill) => (fill === "land" ? "var(--world-land)" : fill);

/** A control wider than a phone slides under the finger, and fades where there is more of it. */
function Strip({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { onScroll, attributes } = useHiddenEdges(ref);
  return <div ref={ref} className="world-strip" onScroll={onScroll} {...attributes}>{children}</div>;
}

/** A world map with its views, its key and a place to read one country. */
export function MapExplorer({ label, places, layers, defaultLayer, totalLabel, defaultView = "world", focus, defaultSelected, onLayerChange, onSelect }: MapExplorerProps) {
  const interactive = useInteractive();
  const finderId = useId();
  const [layerId, setLayerId] = useState(defaultLayer ?? layers[0].id);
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

  function select(iso3: string | null) {
    setSelected(iso3);
    onSelect?.(iso3);
  }

  return (
    <div className="world" data-interactive={interactive ? "" : undefined}>
      <div className="world__bar">
        <Strip>
          <SegmentedControl value={view} options={VIEW_OPTIONS} onChange={setView} ariaLabel="Part of the world" />
        </Strip>
        {layers.length > 1 ? (
          <Strip>
            <SegmentedControl
              value={layerId}
              options={layers.map((each) => ({ value: each.id, label: each.label ?? each.id }))}
              onChange={(next) => {
                setLayerId(next);
                onLayerChange?.(next);
              }}
              ariaLabel="Colour the map by"
            />
          </Strip>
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
          centredOn={kept ?? (isEntry(focus) ? focus : null)}
          selected={selected}
          onSelect={select}
          interactive={interactive}
        />
      </div>
      <div className="world__reading">
        <div className="world-finder">
          <label htmlFor={finderId}>Find a country</label>
          <select
            id={finderId}
            className="editorial-inline-select"
            value={selected ?? ""}
            onChange={(event) => {
              select(event.target.value || null);
              setView("world");
            }}
          >
            <option value="">None selected</option>
            {places.map(({ iso3, name }) => <option key={iso3} value={iso3}>{name}</option>)}
          </select>
        </div>
        <div className="world-reading" role="status" style={{ "--world-rows": places[0]?.rows.length ?? 0 } as CSSProperties}>
          {place ? (
            <>
              <div className="world-reading__name">{place.href ? <Link href={place.href}>{place.name}</Link> : place.name}</div>
              <ReadoutRows rows={place.rows} />
              {place.note ? <p>{place.note}</p> : null}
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
