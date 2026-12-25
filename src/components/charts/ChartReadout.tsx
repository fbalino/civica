"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import { nearestHit, placeReadout, type HitBox } from "@/lib/charts/nearest";

export interface ChartMarkRow {
  label: string;
  /** Already formatted. Browsers and the server can format differently. */
  value: string;
  /** Shows the series key beside the row. */
  color?: string;
}

/** One thing a reader can point at. Matches drawings by their `mark` id. */
export interface ChartMark {
  id: string;
  title: string;
  rows?: readonly ChartMarkRow[];
  note?: string;
}

const subscribeNever = () => () => {};
/** False on the server and while hydrating, so a page without scripts gets no dead tab stop. */
const useInteractive = () => useSyncExternalStore(subscribeNever, () => true, () => false);

const PAGE = 10;
const KEYS: Record<string, (index: number, last: number) => number> = {
  ArrowRight: (index) => index + 1,
  ArrowDown: (index) => index + 1,
  ArrowLeft: (index) => index - 1,
  ArrowUp: (index) => index - 1,
  PageDown: (index) => index + PAGE,
  PageUp: (index) => index - PAGE,
  Home: () => 0,
  End: (_, last) => last,
};

const marked = (root: HTMLElement, id: string) =>
  root.querySelectorAll<HTMLElement | SVGElement>(`[data-mark="${CSS.escape(id)}"]`);

/**
 * The interaction every chart shares. It reads where marks are from the page
 * itself, so it works for any drawing and any width:
 *
 * - a mouse or pen reads the nearest mark; touch does the same on tap or on a
 *   sideways drag, and vertical drags still scroll the page;
 * - the chart is one tab stop; arrows, Page Up and Down, Home and End move
 *   between marks; Escape closes the readout;
 * - keyboard moves are announced, pointer moves are not.
 */
export function ChartReadout({
  label,
  marks,
  dimOthers = false,
  children,
}: {
  label: string;
  marks: readonly ChartMark[];
  dimOthers?: boolean;
  children: ReactNode;
}) {
  const interactive = useInteractive();
  const hintId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const hitsRef = useRef<HitBox[] | null>(null);
  const lastIndexRef = useRef(0);
  const [reading, setReading] = useState<{ hit: HitBox; spoken: boolean } | null>(null);
  const active = reading ? marks.find((mark) => mark.id === reading.hit.id) : undefined;

  /** Boxes of the marks that are on screen now, measured once per layout. */
  const measure = useCallback((): HitBox[] => {
    const root = rootRef.current;
    if (!root) return [];
    if (hitsRef.current) return hitsRef.current;
    const origin = root.getBoundingClientRect();
    const known = new Set(marks.map((mark) => mark.id));
    const hits: HitBox[] = [];
    for (const element of root.querySelectorAll<HTMLElement | SVGElement>("[data-mark]")) {
      const id = element.dataset.mark as string;
      const box = element.getBoundingClientRect();
      if (!known.has(id) || (box.width === 0 && box.height === 0)) continue;
      hits.push({
        id,
        left: box.left - origin.left,
        right: box.right - origin.left,
        top: box.top - origin.top,
        bottom: box.bottom - origin.top,
      });
    }
    hitsRef.current = hits;
    return hits;
  }, [marks]);

  const close = useCallback(() => setReading(null), []);

  const read = useCallback((hit: HitBox | null, spoken: boolean) => {
    if (!hit) return;
    const index = marks.findIndex((mark) => mark.id === hit.id);
    lastIndexRef.current = index;
    setReading((current) =>
      current && current.hit.id === hit.id && current.hit.left === hit.left && current.hit.top === hit.top && current.spoken === spoken
        ? current
        : { hit, spoken },
    );
  }, [marks]);

  // A new width or new marks move everything: measure again and stop pointing at the old place.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let width = root.clientWidth;
    const observer = new ResizeObserver(() => {
      if (root.clientWidth === width) return;
      width = root.clientWidth;
      hitsRef.current = null;
      close();
    });
    observer.observe(root);
    return () => {
      observer.disconnect();
      hitsRef.current = null;
    };
  }, [marks, close]);

  // A tap elsewhere closes the readout that touch leaves open.
  const open = reading !== null;
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, close]);

  // The drawing is server markup, so its highlight is set on the elements themselves.
  const activeId = active?.id;
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || activeId === undefined) return;
    const elements = marked(root, activeId);
    for (const element of elements) element.dataset.active = "";
    root.dataset.reading = "";
    return () => {
      for (const element of elements) delete element.dataset.active;
      delete root.dataset.reading;
    };
  }, [activeId]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const bubble = bubbleRef.current;
    if (!root || !bubble || !reading) return;
    const box = root.getBoundingClientRect();
    const { left, top } = placeReadout(
      reading.hit,
      { width: bubble.offsetWidth, height: bubble.offsetHeight },
      {
        left: Math.max(0, -box.left),
        right: Math.min(box.width, document.documentElement.clientWidth - box.left),
        top: -box.top,
        bottom: window.innerHeight - box.top,
      },
    );
    bubble.style.transform = `translate(${left}px, ${top}px)`;
  }, [reading]);

  function onPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.type === "pointerenter") hitsRef.current = null;
    const origin = event.currentTarget.getBoundingClientRect();
    read(nearestHit(measure(), event.clientX - origin.left, event.clientY - origin.top), false);
  }

  /** Reads the mark at `index`, or the next visible one in the direction of travel. */
  function readIndex(index: number, direction: 1 | -1) {
    const hits = measure();
    for (let i = Math.max(0, Math.min(marks.length - 1, index)); i >= 0 && i < marks.length; i += direction) {
      const hit = hits.find((candidate) => candidate.id === marks[i].id);
      if (hit) return read(hit, true);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      if (open) event.stopPropagation();
      return close();
    }
    const move = KEYS[event.key];
    if (!move) return;
    event.preventDefault();
    const target = open || event.key === "Home" || event.key === "End" ? move(lastIndexRef.current, marks.length - 1) : lastIndexRef.current;
    readIndex(target, target >= lastIndexRef.current ? 1 : -1);
  }

  function onFocus(event: FocusEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || !event.currentTarget.matches(":focus-visible")) return;
    hitsRef.current = null;
    readIndex(Math.min(lastIndexRef.current, marks.length - 1), 1);
  }

  return (
    <div
      ref={rootRef}
      className="chart-stage chart-stage--interactive"
      data-dim-others={dimOthers ? "" : undefined}
      role={interactive ? "application" : "group"}
      aria-label={label}
      aria-roledescription={interactive ? "interactive chart" : undefined}
      aria-describedby={interactive ? hintId : undefined}
      tabIndex={interactive ? 0 : undefined}
      onPointerEnter={onPointer}
      onPointerDown={onPointer}
      onPointerMove={onPointer}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch") close();
      }}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      {children}
      {interactive ? (
        <>
          <p id={hintId} className="sr-only">
            Use the arrow keys to move through {marks.length} {marks.length === 1 ? "mark" : "marks"}. Escape closes the
            reading. The same data is in the table after the chart.
          </p>
          <p className="sr-only" role="status">
            {active && reading?.spoken ? spokenText(active) : ""}
          </p>
        </>
      ) : null}
      {active ? (
        <div ref={bubbleRef} className="chart-readout" aria-hidden="true">
          <div className="chart-readout__title">{active.title}</div>
          {active.rows?.length ? (
            <dl>
              {active.rows.map((row) => (
                <div key={row.label}>
                  <dt>
                    {row.color ? (
                      <span className="chart-key" data-shape="line" style={{ "--chart-mark": row.color } as CSSProperties} />
                    ) : null}
                    {row.label}
                  </dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {active.note ? <div className="chart-readout__note">{active.note}</div> : null}
        </div>
      ) : null}
    </div>
  );
}

function spokenText({ title, rows = [], note }: ChartMark): string {
  return [title, ...rows.map((row) => `${row.label}: ${row.value}`), note].filter(Boolean).join(". ");
}
