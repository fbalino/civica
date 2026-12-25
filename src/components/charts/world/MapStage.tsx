"use client";

import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import { PLANE_HEIGHT, PLANE_WIDTH } from "./geometry/projection";
import shapes from "./geometry/world.svg";
import { LAYOUT_WIDTH } from "@/lib/charts/measure";
import { placeReadout } from "@/lib/charts/nearest";
import { HatchPattern, PlotLabel } from "../marks";
import { moveBubble, ReadoutBubble, spokenText, type ChartMarkRow } from "../ReadoutBubble";
import { useHiddenEdges } from "./edges";
import {
  allPlaces,
  bestScroll,
  canvasPosition,
  canvasWidth,
  fittingNames,
  MAP_ASPECT,
  MAP_TIERS,
  pointsInView,
  smallStates,
  viewFrame,
  WORLD_MIN_WIDTH,
  type MapPoint,
  type WorldView,
} from "./layout";
import { nearestPoint, nextByLetter, stepFrom, type Direction } from "./navigate";

/** `hatch` is the no-data pattern. `land` is a country with nothing to colour. */
export type MapFill = "hatch" | "land" | (string & {});

export interface MapGroup {
  id: string;
  label: string;
  fill: MapFill;
}

export interface MapPlace {
  iso3: string;
  name: string;
  rows: readonly ChartMarkRow[];
  note?: string;
  href?: string;
}

export interface MapStageProps {
  label: string;
  /** In alphabetical order. */
  places: readonly MapPlace[];
  groups: readonly MapGroup[];
  /** Id of the group that colours each country, by ISO3 code. */
  groupOf: Readonly<Record<string, string>>;
  view: WorldView;
  /** Only this group keeps its strength. */
  isolated: string | null;
  /** Where the world is wider than the pane, the group it is scrolled to. Null: wherever most countries are. */
  centredOn: string | null;
  selected: string | null;
  onSelect(iso3: string | null): void;
  interactive: boolean;
}

const TOUCH_REACH = 22;
const MOUSE_REACH = 7;
const HATCH_PIXELS = 1000;

const shape = (id: string) => `${shapes.src}#${id}`;
const isDirection = (key: string): key is Direction => /^Arrow(Up|Down|Left|Right)$/.test(key);

/**
 * The drawing shared by every world chart. Shapes come from one cached file and
 * take their colour here, so the server sends a finished map and a page with
 * two maps loads them once. Names, borders and markers keep their size in
 * every view.
 *
 * The figure's own `ChartReadout` finds marks by their boxes, and countries'
 * boxes overlap, so a map reads the shape under the pointer instead.
 */
export function MapStage({ label, places, groups, groupOf, view, isolated, centredOn, selected, onSelect, interactive }: MapStageProps) {
  const base = useId().replace(/\W/g, "");
  const hatchId = `hatch${base}`;
  const hintId = `hint${base}`;
  const paneRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [paneWidth, setPaneWidth] = useState<number>(LAYOUT_WIDTH.roomy);
  const [reading, setReading] = useState<{ iso3: string; at?: { x: number; y: number }; spoken: boolean } | null>(null);
  const { onScroll, attributes: edges } = useHiddenEdges(scrollerRef);

  const codes = useMemo(() => places.map(({ iso3 }) => iso3), [places]);
  const points = useMemo(() => pointsInView(view, paneWidth, codes), [view, paneWidth, codes]);
  const active = reading ? places.find(({ iso3 }) => iso3 === reading.iso3) : undefined;
  const close = useCallback(() => setReading(null), []);

  useEffect(() => {
    const pane = paneRef.current;
    if (!pane) return;
    const observer = new ResizeObserver(() => {
      // Zero while the page around it is still hidden.
      if (pane.clientWidth === 0) return;
      setPaneWidth(pane.clientWidth);
      setReading(null);
    });
    observer.observe(pane);
    return () => observer.disconnect();
  }, []);

  // A closer view is framed by its position; the world view shows the part that holds most of the group in question.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const canvas = canvasWidth(view, paneWidth);
    if (view !== "world" || canvas <= paneWidth) {
      scroller.scrollLeft = 0;
      return;
    }
    const wanted = points.filter(({ iso3 }) => centredOn === null || groupOf[iso3] === centredOn);
    scroller.scrollLeft = bestScroll(wanted.map(({ x }) => x), paneWidth, canvas);
  }, [view, paneWidth, points, centredOn, groupOf]);

  /** Brings a point into a world view that is wider than its pane. */
  const reveal = useCallback((point: MapPoint) => {
    const scroller = scrollerRef.current;
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth || view !== "world") return;
    const margin = scroller.clientWidth / 5;
    if (point.x < scroller.scrollLeft + margin || point.x > scroller.scrollLeft + scroller.clientWidth - margin) {
      scroller.scrollLeft = point.x - scroller.clientWidth / 2;
    }
  }, [view]);

  useLayoutEffect(() => {
    const point = selected ? points.find(({ iso3 }) => iso3 === selected) : undefined;
    if (point) reveal(point);
  }, [selected, points, reveal]);

  useLayoutEffect(() => {
    const pane = paneRef.current;
    const canvas = canvasRef.current;
    const bubble = bubbleRef.current;
    if (!pane || !canvas || !bubble || !reading) return;
    const box = pane.getBoundingClientRect();
    const point = points.find(({ iso3 }) => iso3 === reading.iso3);
    const map = canvas.getBoundingClientRect();
    const x = reading.at?.x ?? (point?.x ?? 0) + map.left - box.left;
    const y = reading.at?.y ?? (point?.y ?? 0) + map.top - box.top;
    moveBubble(bubble, box.width < LAYOUT_WIDTH.wide, (size) =>
      placeReadout({ left: x - 8, right: x + 8, top: y - 8, bottom: y + 8 }, size, {
        room: { left: 0, right: box.width, top: -box.top, bottom: window.innerHeight - box.top },
        // Names on the map are not kept clear: the country being read is named in the readout.
        words: [],
        end: box.height,
        docked: box.width < LAYOUT_WIDTH.wide,
      }),
    );
  }, [reading, points]);

  /** The country drawn under the pointer, or a small one within reach of it. */
  function countryAt(event: { target: EventTarget; clientX: number; clientY: number }, reach: number): string | null {
    const map = canvasRef.current?.getBoundingClientRect();
    if (!map) return null;
    const under = (event.target as Element).closest<SVGElement | HTMLElement>("[data-place]")?.dataset.place;
    return under ?? nearestPoint(points, event.clientX - map.left, event.clientY - map.top, reach)?.iso3 ?? null;
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") return;
    const iso3 = countryAt(event, MOUSE_REACH);
    if (!iso3) return close();
    const box = event.currentTarget.getBoundingClientRect();
    setReading({ iso3, at: { x: event.clientX - box.left, y: event.clientY - box.top }, spoken: false });
  }

  function read(iso3: string) {
    const point = points.find((candidate) => candidate.iso3 === iso3);
    if (!point) return;
    reveal(point);
    setReading({ iso3, spoken: true });
  }

  /** Where the keyboard starts: the selection, or the country in the middle of the view. */
  function start(): string | undefined {
    if (selected && points.some(({ iso3 }) => iso3 === selected)) return selected;
    const { centreX, centreY } = viewFrame(view);
    const width = canvasWidth(view, paneWidth);
    return nearestPoint(points, centreX * width, (centreY * width) / MAP_ASPECT, Infinity)?.iso3;
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return;
    const current = reading?.iso3 ?? start();
    if (!current) return;
    if (isDirection(event.key)) {
      event.preventDefault();
      read(reading ? (stepFrom(points, current, event.key) ?? current) : current);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(current);
    } else if (event.key === "Escape") {
      if (reading) event.stopPropagation();
      close();
    } else if (/^\p{L}$/u.test(event.key)) {
      const visible = places.filter(({ iso3 }) => points.some((point) => point.iso3 === iso3));
      const next = nextByLetter(visible, current, event.key);
      if (next) read(next.iso3);
    }
  }

  const frame = viewFrame(view);
  const fills = fillsOf(groups);
  const outlined = [...new Set([selected, reading?.iso3])].filter((iso3) => iso3 != null);
  return (
    <div
      ref={paneRef}
      className="world-pane"
      role={interactive ? "application" : "group"}
      aria-label={label}
      aria-roledescription={interactive ? "interactive map" : undefined}
      aria-describedby={interactive ? hintId : undefined}
      tabIndex={interactive ? 0 : undefined}
      {...(view === "world" ? edges : null)}
      style={{
        "--world-min": `${WORLD_MIN_WIDTH}px`,
        "--world-aspect": MAP_ASPECT,
        "--world-fit-w": frame.fitWidth,
        "--world-fit-h": frame.fitHeight,
        "--world-cx": frame.centreX,
        "--world-cy": frame.centreY,
      } as CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={close}
      onClick={(event) => onSelect(countryAt(event, TOUCH_REACH))}
      onKeyDown={onKeyDown}
      onFocus={(event) => {
        const first = event.target === event.currentTarget && event.currentTarget.matches(":focus-visible") ? start() : undefined;
        if (first) read(first);
      }}
      onBlur={close}
    >
      <div ref={scrollerRef} className="world-scroller" data-view={view} onScroll={onScroll}>
        <div ref={canvasRef} className="world-canvas">
          <svg className="world-svg" viewBox={`0 0 ${PLANE_WIDTH} ${PLANE_HEIGHT}`} aria-hidden="true" focusable="false">
            <HatchPattern id={hatchId} scale={PLANE_WIDTH / (interactive ? canvasWidth(view, paneWidth) : HATCH_PIXELS)} />
            <Countries places={places} groups={groups} groupOf={groupOf} isolated={isolated} hatch={`url(#${hatchId})`} />
            {outlined.map((iso3) => (
              <Fragment key={iso3}>
                <use href={shape(iso3)} className="world-outline" data-selected={iso3 === selected ? "" : undefined} />
                {/* Drawn again on top, so the outline sits outside and never hides a small country. */}
                <use href={shape(iso3)} className="world-lifted" style={{ fill: paint(fills, groupOf[iso3], `url(#${hatchId})`) }} />
              </Fragment>
            ))}
          </svg>
          <Names places={places} groups={groups} groupOf={groupOf} isolated={isolated} view={view} />
          <Markers places={places} groups={groups} groupOf={groupOf} isolated={isolated} view={view} selected={selected} active={reading?.iso3} />
        </div>
      </div>
      {interactive ? (
        <>
          <p id={hintId} className="sr-only">
            Use the arrow keys to move between countries, or type the first letter of a name. Enter selects a country, Escape
            closes the reading. The same data is in the table after the map.
          </p>
          <p className="sr-only" role="status">
            {active && reading?.spoken ? spokenText({ title: active.name, rows: active.rows, note: active.note }) : ""}
          </p>
        </>
      ) : null}
      {active ? <ReadoutBubble ref={bubbleRef} title={active.name} rows={active.rows} note={active.note} /> : null}
    </div>
  );
}

type Coloured = Pick<MapStageProps, "places" | "groups" | "groupOf" | "isolated">;

const dimmed = (group: string, isolated: string | null) => (isolated !== null && group !== isolated ? "" : undefined);
/** Classes arrive one after another, in the order of the key. */
const arriving = (groups: readonly MapGroup[], group: string) =>
  ({ "--at": Math.round((Math.max(0, groups.findIndex(({ id }) => id === group)) / groups.length) * 100) / 100 }) as CSSProperties;
const fillsOf = (groups: readonly MapGroup[]) => new Map(groups.map(({ id, fill }) => [id, fill]));

/** Undefined leaves a country in the plain land colour of world.css. */
function paint(fills: ReadonlyMap<string, MapFill>, group: string | undefined, hatch: string): string | undefined {
  const fill = group === undefined ? undefined : fills.get(group);
  return fill === "hatch" ? hatch : fill === "land" ? undefined : fill;
}

const Countries = memo(function Countries({ places, groups, groupOf, isolated, hatch }: Coloured & { hatch: string }) {
  const fills = fillsOf(groups);
  const listed = new Set(places.map(({ iso3 }) => iso3));
  return (
    <>
      <use href={shape("graticule")} className="world-graticule" />
      <g className="world-quiet">
        {["other", ...allPlaces.filter((iso3) => !listed.has(iso3))].map((id) => <use key={id} href={shape(id)} />)}
      </g>
      <g className="world-countries">
        {/* One flat list, keyed by country, so that a change of layer recolours each shape where it is. */}
        {places.map(({ iso3 }) => (
          <use
            key={iso3}
            href={shape(iso3)}
            data-place={iso3}
            data-enter="fade"
            data-dim={dimmed(groupOf[iso3], isolated)}
            style={{ fill: paint(fills, groupOf[iso3], hatch), ...arriving(groups, groupOf[iso3]) }}
          />
        ))}
      </g>
    </>
  );
});

const Names = memo(function Names({ places, groups, groupOf, isolated, view }: Coloured & { view: WorldView }) {
  const fills = fillsOf(groups);
  return (
    <div className="chart-labels world-names" aria-hidden="true">
      {fittingNames(view, places).map(({ iso3, name, tiers }) => {
        const group = groupOf[iso3];
        const fill = fills.get(group);
        const plain = fill === undefined || fill === "hatch" || fill === "land";
        return (
          <span key={iso3} data-tiers={tiers.join(" ")} data-dim={dimmed(group, isolated)} data-hatched={fill === "hatch" ? "" : undefined}>
            <PlotLabel {...canvasPosition(iso3)} onFill={plain ? undefined : fill}>{name}</PlotLabel>
          </span>
        );
      })}
    </div>
  );
});

function Markers({ places, groups, groupOf, isolated, view, selected, active }: Coloured & { view: WorldView; selected: string | null; active?: string }) {
  const fills = fillsOf(groups);
  const codes = places.map(({ iso3 }) => iso3);
  return (
    <div className="world-markers" aria-hidden="true">
      {MAP_TIERS.map((tier) => (
        <Fragment key={tier}>
          {smallStates(view, tier, codes).map(({ iso3, dx, dy }) => {
            const group = groupOf[iso3];
            const fill = fills.get(group) ?? "land";
            const { x, y } = canvasPosition(iso3);
            return (
              <span
                key={iso3}
                className="world-marker"
                data-enter="fade"
                data-tiers={tier}
                data-place={iso3}
                data-fill={fill === "hatch" || fill === "land" ? fill : undefined}
                data-dim={dimmed(group, isolated)}
                data-active={iso3 === selected ? "selected" : iso3 === active ? "" : undefined}
                style={{ left: `${x}%`, top: `${y}%`, "--chart-mark": fill, "--world-dx": `${dx}px`, "--world-dy": `${dy}px`, ...arriving(groups, group) } as CSSProperties}
              />
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}
