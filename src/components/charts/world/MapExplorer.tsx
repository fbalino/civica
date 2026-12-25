"use client";

import Link from "next/link";
import { useId, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { hasPlace, WORLD_VIEWS, type WorldView } from "./layout";
import { MapStage, PlaceRows, type MapFill, type MapGroup, type MapPlace } from "./MapStage";

export interface KeyEntry extends MapGroup {
  /** Countries in the group that belong to the total. */
  count: number;
}

export interface MapExplorerProps {
  label: string;
  /** In alphabetical order. */
  places: readonly MapPlace[];
  entries: readonly KeyEntry[];
  /** What the counts add up to, such as "Sovereign states". */
  totalLabel: string;
  keyTitle?: string;
  /** A second control beside the views, such as a layer switch. */
  children?: ReactNode;
  defaultView?: WorldView;
  selected: string | null;
  onSelect(iso3: string | null): void;
}

const subscribeNever = () => () => {};
/** False on the server, so a page without scripts shows no control that would do nothing. */
const useInteractive = () => useSyncExternalStore(subscribeNever, () => true, () => false);

const VIEW_OPTIONS = WORLD_VIEWS.map(({ id, label }) => ({ value: id, label }));

const colour = (fill: MapFill) => (fill === "land" ? "var(--world-land)" : fill);

/** A world map with its views, its key and a place to read one country. */
export function MapExplorer({ label, places, entries, totalLabel, keyTitle, children, defaultView = "world", selected, onSelect }: MapExplorerProps) {
  const interactive = useInteractive();
  const finderId = useId();
  const [view, setView] = useState<WorldView>(defaultView);
  const [pinned, setPinned] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const groupIds = new Set(entries.map(({ id }) => id));
  const isolated = [pointed, pinned].find((id) => id !== null && groupIds.has(id)) ?? null;
  const drawn = places.filter(({ iso3 }) => hasPlace(iso3));
  const place = places.find(({ iso3 }) => iso3 === selected);
  const most = Math.max(1, ...entries.map(({ count }) => count));
  const total = entries.reduce((sum, { count }) => sum + count, 0);

  return (
    <div className="world" data-interactive={interactive ? "" : undefined}>
      <div className="world__bar">
        <div className="world-strip">
          <SegmentedControl value={view} options={VIEW_OPTIONS} onChange={setView} ariaLabel="Part of the world" />
        </div>
        {children ? <div className="world-strip">{children}</div> : null}
      </div>
      <div className="world__map">
        <MapStage
          label={label}
          places={drawn}
          groups={entries}
          view={view}
          isolated={isolated}
          selected={selected}
          onSelect={onSelect}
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
              onSelect(event.target.value || null);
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
              <PlaceRows rows={place.rows} />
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
          {entries.map(({ id, label: name, fill, count }) => (
            <li key={id}>
              <button
                type="button"
                disabled={!interactive}
                aria-pressed={pinned === id}
                onClick={() => setPinned(pinned === id ? null : id)}
                onPointerEnter={(event) => event.pointerType === "mouse" && setPointed(id)}
                onPointerLeave={() => setPointed(null)}
              >
                <span className="chart-key" style={{ "--chart-mark": colour(fill) } as CSSProperties} data-shape={fill === "hatch" ? "hatch" : "box"} aria-hidden="true" />
                <span className="world-key__name">{name}</span>
                <span className="world-key__count">{count}</span>
                <span
                  className="world-key__bar"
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
      </div>
    </div>
  );
}
