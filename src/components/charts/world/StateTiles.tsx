"use client";

import Link from "next/link";
import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { ClassMark } from "@/components/country/ClassMark";
import { filedUnder, LetterPicker } from "@/components/country/LetterPicker";
import { Button } from "@/components/editorial/Button";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { comparePublicLabels } from "@/lib/i18n/presentation";
import { placeReadout } from "@/lib/charts/nearest";
import { useArrival } from "../arrival";
import { useInteractive } from "../interactive";
import { moveBubble, ReadoutBubble } from "../ReadoutBubble";
import type { MapClass, MapLayer } from "./layers";
import { ControlStrip } from "./ControlStrip";
import { stepFrom } from "./navigate";
import { blockOf, regionOf, rowsFor, TILE_COLUMNS, TILE_REGIONS, tilePlace, type TileRegion } from "./tiles";

export interface TileState {
  iso3: string;
  name: string;
  href: string;
}

export type TileView = "map" | "class" | "a-z";

export interface StateTilesProps {
  /** Every sovereign state, once. */
  states: readonly TileState[];
  /** Publishers' classes to colour by. The first is shown first. */
  layers: readonly [MapLayer, ...MapLayer[]];
  defaultView?: TileView;
  /** `on-load` for the tiles a page opens with: they arrive class by class from the first frame. As on every figure. */
  arrival?: "in-view" | "on-load";
  /** The heading and the words that go with the tiles, above their key. */
  children?: ReactNode;
}

const VIEWS: readonly { value: TileView; label: string }[] = [
  { value: "map", label: "Map" },
  { value: "class", label: "By class" },
  { value: "a-z", label: "A to Z" },
];
const REGIONS: readonly { value: TileRegion; label: string }[] = [{ value: "world", label: "World" }, ...TILE_REGIONS.map(({ id, label }) => ({ value: id, label }))];
const BLOCKS = Object.fromEntries(TILE_REGIONS.map(({ id, codes }) => [id, blockOf(codes)]));
/** Where a region's name stands on the grid. */
const REGION_NAMES = [
  { name: "North America", column: 1, row: 2 },
  { name: "South America", column: 3, row: 15 },
  { name: "Europe", column: 17, row: 1 },
  { name: "Africa", column: 17, row: 17 },
  { name: "Asia", column: 20, row: 3 },
  { name: "Oceania", column: 28, row: 10 },
];

const NONE: MapClass = { key: "none", label: "No class", color: "var(--rule-mid)" };
const LIST_COLUMNS = 6;
const classOf = (layer: MapLayer, iso3: string) => layer.classes.find(({ key }) => key === layer.values[iso3]) ?? NONE;
const labelOf = (layer: MapLayer, found: MapClass) => (found === NONE ? (layer.missingLabel ?? "No data") : found.label);
/** Milliseconds, from tokens.css, so that script and styles never disagree. */
const timing = (token: string) => {
  const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
};

/**
 * One tile for one sovereign state, whatever its size: on a map, under its
 * class, or in the alphabet. It is one list of links with three arrangements,
 * so nothing has to be loaded to change between them, and the tiles travel to
 * their new places.
 */
export function StateTiles({ states, layers, defaultView = "map", arrival, children }: StateTilesProps) {
  const base = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  useArrival(listRef);
  const interactive = useInteractive();
  const [view, setView] = useState(defaultView);
  const [layerId, setLayerId] = useState(layers[0].id);
  const [region, setRegion] = useState<TileRegion>("world");
  const [picked, setPicked] = useState<string | null>(null);
  const [letter, setLetter] = useState("A");
  const [reading, setReading] = useState<{ iso3: string; at?: { x: number; y: number } } | null>(null);
  const [stop, setStop] = useState<string | null>(null);
  // A state tapped where tiles are too small for their codes: it is named before it is opened.
  const [asked, setAsked] = useState<string | null>(null);
  const byTouch = useRef(false);

  const layer = layers.find(({ id }) => id === layerId) ?? layers[0];
  const sorted = useMemo(() => states.filter(({ iso3 }) => tilePlace(iso3)).sort((a, b) => comparePublicLabels(a.name.replace(/^The /, ""), b.name.replace(/^The /, ""))), [states]);
  const classes = useMemo(() => {
    const members = (key: string) => sorted.filter(({ iso3 }) => classOf(layer, iso3).key === key);
    return [...layer.classes, NONE].map((each) => ({ ...each, label: labelOf(layer, each.key === NONE.key ? NONE : each), members: members(each.key) })).filter(({ key, members: found }) => key !== NONE.key || found.length > 0);
  }, [layer, sorted]);
  const byIso = useMemo(() => new Map(sorted.map((state) => [state.iso3, state])), [sorted]);

  // The list is in the order it reads: class after class under their names, or the alphabet.
  const entries = view === "class" ? classes.flatMap(({ key, label, members }) => [{ heading: label, key }, ...members]) : sorted;
  const rows = rowsFor(entries.map((entry) => "heading" in entry), LIST_COLUMNS);
  const most = Math.max(...classes.map(({ members }) => members.length));

  /** Changes the arrangement: the tiles travel class by class, and the words arrive after them. */
  const arrange = (change: () => void) => {
    const list = listRef.current;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tiles = () => [...(list?.querySelectorAll<HTMLElement>("[data-tile]") ?? [])];
    const before = calm ? null : new Map(tiles().map((tile) => [tile.dataset.tile, tile.getBoundingClientRect()]));
    setReading(null);
    flushSync(change);
    if (!before || !list) return;
    const [slow, quick, fade] = [timing("--duration-slow"), timing("--duration-quick"), timing("--duration-base")];
    const easing = getComputedStyle(document.documentElement).getPropertyValue("--ease-in-out");
    for (const tile of tiles()) {
      const [from, to] = [before.get(tile.dataset.tile), tile.getBoundingClientRect()];
      if (!from?.width || !to.width) continue;
      const order = classes.findIndex(({ key }) => key === classOf(layer, tile.dataset.tile ?? "").key);
      tile.getAnimations().forEach((animation) => animation instanceof CSSAnimation || animation.cancel());
      tile.animate(
        [
          { transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width})` },
          { transform: "none" },
        ],
        { duration: slow, delay: (Math.max(0, order) / classes.length) * quick, easing, fill: "backwards" },
      );
    }
    for (const words of list.querySelectorAll<HTMLElement>("[data-words]")) {
      if (words.getClientRects().length > 0) words.animate([{ opacity: 0 }, {}], { duration: fade, delay: slow + quick, fill: "backwards" });
    }
  };

  useLayoutEffect(() => {
    const [root, bubble] = [rootRef.current, bubbleRef.current];
    const tile = reading && root?.querySelector(`[data-tile="${reading.iso3}"]`);
    if (!root || !bubble || !tile) return;
    const [box, mark] = [root.getBoundingClientRect(), tile.getBoundingClientRect()];
    const [x, y] = reading.at ? [reading.at.x - box.left, reading.at.y - box.top] : [mark.left - box.left + mark.width / 2, mark.top - box.top];
    moveBubble(bubble, false, (size) =>
      placeReadout({ left: x - 8, right: x + 8, top: y - 8, bottom: y + 8 }, size, { room: { left: 0, right: box.width, top: -box.top, bottom: window.innerHeight - box.top }, words: [], end: box.height, docked: false }),
    );
  }, [reading]);

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    const iso3 = (event.target as Element).closest<HTMLElement>("[data-state]")?.dataset.state;
    setReading(iso3 ? { iso3, at: { x: event.clientX, y: event.clientY } } : null);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    byTouch.current = false;
    const from = (event.target as Element).closest<HTMLElement>("[data-state]")?.dataset.state;
    if (event.key === "Escape") return setReading(null);
    if (!from || !/^Arrow(Up|Down|Left|Right)$/.test(event.key)) return;
    event.preventDefault();
    const points = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-tile]")].flatMap((tile) => {
      const box = tile.getBoundingClientRect();
      return box.width > 0 ? [{ iso3: tile.dataset.tile ?? "", x: box.left + box.width / 2, y: box.top + box.height / 2 }] : [];
    });
    const to = stepFrom(points, from, event.key as "ArrowUp");
    if (to) event.currentTarget.querySelector<HTMLElement>(`[data-state="${to}"]`)?.focus();
  };

  const pick = (key: string) => {
    setReading(null);
    setPicked(picked === key ? null : key);
  };
  const shown = reading ? byIso.get(reading.iso3) : undefined;
  const named = asked ? byIso.get(asked) : undefined;
  const namedClass = named && classOf(layer, named.iso3);
  // On a phone a list shows one class or one letter at a time, and the map one region.
  const oneClass = picked ?? classes[0]?.key;
  const isOff = ({ iso3, name }: TileState) =>
    view === "class" ? classOf(layer, iso3).key !== oneClass : view === "a-z" ? filedUnder(name) !== letter : region !== "world" && regionOf(iso3) !== region;
  // The one tab stop is always a tile that is on show, at any width.
  const last = stop ? byIso.get(stop) : undefined;
  const stopAt = (last && !isOff(last) ? last : sorted.find((state) => !isOff(state)))?.iso3;

  return (
    <div
      ref={rootRef}
      className="state-tiles"
      data-view={view}
      data-region={region}
      style={{ "--tiles-columns": TILE_COLUMNS, "--tiles-region-columns": region === "world" ? TILE_COLUMNS : BLOCKS[region].columns, "--tiles-rows": rows } as CSSProperties}
    >
      <div className="state-tiles__about">
        {children}
        <div className="state-tiles__find">
          {/* Territories have no tile, but a reader may look for one. */}
          <CountrySearchCombobox placeholder="Find a country" ariaLabel="Search countries and areas" />
        </div>
      </div>
      <div className="state-tiles__key">
        {layers.length > 1 ? (
          <ControlStrip>
            <SegmentedControl
              value={layer.id}
              options={layers.map(({ id, label }) => ({ value: id, label }))}
              onChange={(id) => (view === "class" ? arrange(() => { setLayerId(id); setPicked(null); }) : (setLayerId(id), setPicked(null)))}
              ariaLabel="Colour the tiles by"
            />
          </ControlStrip>
        ) : (
          <p className="state-tiles__layer">{layer.label}</p>
        )}
        <ul aria-label={`Classes, ${layer.label}`}>
          {classes.map(({ key, label, color, round, members }) => (
            <li key={key}>
              <button type="button" aria-pressed={picked === key} onClick={() => pick(key)}>
                <ClassMark color={key === NONE.key ? null : color} round={round} />
                <span>{label}</span>
                <b>{members.length}</b>
                <i style={{ "--chart-mark": color, "--tiles-share": members.length / most } as CSSProperties} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <div className="state-tiles__source">{layer.source}</div>
      </div>
      <div className="state-tiles__field">
        <div className="state-tiles__views">
          <SegmentedControl value={view} options={VIEWS} onChange={(next) => arrange(() => setView(next))} ariaLabel={`Arrange the ${sorted.length} states`} />
          <div className="state-tiles__regions">
            <ControlStrip>
              <SegmentedControl value={region} options={REGIONS} onChange={setRegion} ariaLabel="Part of the world" />
            </ControlStrip>
          </div>
        </div>
        {view === "a-z" ? (
          <div className="state-tiles__letters">
            <LetterPicker label="First letter" available={new Set(sorted.map(({ name }) => filedUnder(name)))} value={letter} onChange={setLetter} />
          </div>
        ) : null}
        <ul
          ref={listRef}
          className="state-tiles__list"
          data-motion={arrival === "on-load" ? "run" : undefined}
          aria-label={`${sorted.length} sovereign states`}
          aria-describedby={`${base}hint`}
          onPointerMove={onPointerMove}
          onPointerDown={(event) => (byTouch.current = event.pointerType !== "mouse")}
          onPointerLeave={() => setReading(null)}
          onKeyDown={onKeyDown}
          onBlur={() => setReading(null)}
        >
          {REGION_NAMES.map(({ name, column, row }) => (
            <li key={name} className="state-tiles__region" aria-hidden="true" data-words="" style={{ gridColumnStart: column, gridRowStart: row }}>{name}</li>
          ))}
          {entries.map((entry) => {
            if ("heading" in entry) {
              return <li key={entry.key} className="state-tiles__heading" data-words="" data-off={entry.key === oneClass ? undefined : ""}>{entry.heading}</li>;
            }
            const { iso3, name, href } = entry;
            const found = classOf(layer, iso3);
            const place = tilePlace(iso3)!;
            const home = regionOf(iso3);
            const block = home ? BLOCKS[home] : null;
            const label = labelOf(layer, found);
            return (
              <li
                key={iso3}
                data-class={found.key}
                data-dim={picked !== null && picked !== found.key ? "" : undefined}
                data-off={isOff(entry) ? "" : undefined}
                style={{
                  "--tile-column": place.column,
                  "--tile-row": place.row,
                  "--tile-region-column": block ? place.column - block.left + 1 : place.column,
                  "--tile-region-row": block ? place.row - block.top + 1 : place.row,
                } as CSSProperties}
              >
                <Link
                  href={href}
                  prefetch={false}
                  className="state-tile"
                  data-state={iso3}
                  data-reading={reading?.iso3 === iso3 || asked === iso3 ? "" : undefined}
                  tabIndex={!interactive || iso3 === stopAt ? undefined : -1}
                  onClick={(event) => {
                    const coded = event.currentTarget.querySelector(".state-tile__code")?.getClientRects().length;
                    if (!byTouch.current || coded || view !== "map" || asked === iso3) return;
                    event.preventDefault();
                    setAsked(iso3);
                  }}
                  onFocus={(event) => {
                    setStop(iso3);
                    if (event.currentTarget.matches(":focus-visible")) setReading({ iso3 });
                  }}
                >
                  <span
                    className="state-tile__mark"
                    data-tile={iso3}
                    data-round={found.round ? "" : undefined}
                    data-empty={found === NONE ? "" : undefined}
                    aria-hidden="true"
                    style={{ "--chart-fill": found.color, "--at": Math.max(0, classes.findIndex(({ key }) => key === found.key)) / classes.length } as CSSProperties}
                  >
                    <span className="state-tile__fill" data-enter="pop" />
                    <span className="state-tile__code">{iso3}</span>
                  </span>
                  <span className="state-tile__name" data-words="">{name}</span>
                  <span className="sr-only">, {label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="state-tiles__asked" role="status" data-named={named ? "" : undefined}>
          {named && namedClass ? (
            <>
              <p>
                <ClassMark color={namedClass === NONE ? null : namedClass.color} round={namedClass.round} /> <b>{named.name}</b>
                <span>{labelOf(layer, namedClass)}</span>
              </p>
              <Button href={named.href} size="sm">Open<span className="sr-only"> {named.name}</span></Button>
            </>
          ) : interactive ? (
            <p>Tap a state to read its name, or choose a part of the world.</p>
          ) : null}
        </div>
        <p id={`${base}hint`} className="sr-only">Arrow keys move from state to state.</p>
      </div>
      {shown ? <ReadoutBubble ref={bubbleRef} title={shown.name} rows={layers.map((each) => ({ label: each.subject, value: labelOf(each, classOf(each, shown.iso3)) }))} /> : null}
    </div>
  );
}
