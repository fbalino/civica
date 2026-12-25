"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { LAYOUT_WIDTH } from "@/lib/charts/measure";
import { nearestHit, placeReadout, type Box, type HitBox } from "@/lib/charts/nearest";
import { useArrival } from "./arrival";
import { useInteractive } from "./interactive";
import { moveBubble, ReadoutBubble, spokenText, type ChartMark } from "./ReadoutBubble";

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

/** Drawings a pointer must be inside to read their marks. Elsewhere in the stage there may be other text. */
const ZONES = ".chart-plot__area, .chart-rows";

type Marked = HTMLElement | SVGElement;
const marked = (root: HTMLElement, id: string) => root.querySelectorAll<Marked>(`[data-mark="${CSS.escape(id)}"]`);

const relativeTo = (origin: DOMRect, { left, right, top, bottom }: DOMRect): Box => ({
  left: left - origin.left,
  right: right - origin.left,
  top: top - origin.top,
  bottom: bottom - origin.top,
});

/** What the rows of a chart draw. A reader compares them, so a reading of one row must not lie on another. */
const ROW_MARKS = ".chart-row .chart-dot, .chart-row .chart-bar--fill";

/** Where everything stands now: the marks on screen, and the words and rows a readout must not cover. */
function measure(root: HTMLElement, ids: ReadonlySet<string>): { hits: HitBox[]; words: Box[] } {
  const origin = root.getBoundingClientRect();
  const zones = new Map<Element, Box>();
  const hits: HitBox[] = [];
  for (const element of root.querySelectorAll<Marked>("[data-mark]")) {
    const id = element.dataset.mark as string;
    const box = element.getBoundingClientRect();
    if (!ids.has(id) || (box.width === 0 && box.height === 0)) continue;
    const area = element.closest(ZONES);
    if (area && !zones.has(area)) zones.set(area, relativeTo(origin, area.getBoundingClientRect()));
    hits.push({ id, ...relativeTo(origin, box), zone: area ? zones.get(area) : undefined });
  }
  const words: Box[] = [];
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (texts.nextNode()) {
    if (!texts.currentNode.nodeValue?.trim() || texts.currentNode.parentElement?.closest(".sr-only, .chart-readout")) continue;
    range.selectNodeContents(texts.currentNode);
    const box = range.getBoundingClientRect();
    if (box.width > 0) words.push(relativeTo(origin, box));
  }
  for (const element of root.querySelectorAll(ROW_MARKS)) words.push(relativeTo(origin, element.getBoundingClientRect()));
  return { hits, words };
}

/**
 * The interaction every chart shares. It reads where marks are from the page
 * itself, so it works for any drawing and any width:
 *
 * - a mouse or pen reads the mark under it, or the nearest one within reach;
 *   touch does the same on tap or on a sideways drag, and vertical drags still
 *   scroll the page;
 * - the chart is one tab stop, a slider over its marks: arrows, Page Up and
 *   Down, Home and End move, Escape closes the readout. Only that slider has a
 *   role, so the words in the drawing stay ordinary text to a screen reader.
 *   With one mark there is nowhere to move, so there is no slider: the title and
 *   the words around the chart already say what that mark is.
 */
export function ChartReadout({ label, marks, startAt, dimOthers = false, onLoad = false, linked = false, children }: {
  label: string;
  marks: readonly ChartMark[];
  /** Id of the mark the keyboard starts from. Default: the first. */
  startAt?: string;
  dimOthers?: boolean;
  onLoad?: boolean;
  /** The table is on another page, behind a link, and not under the chart. */
  linked?: boolean;
  children: ReactNode;
}) {
  const interactive = useInteractive();
  const hintId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<ReturnType<typeof measure> | null>(null);
  const [index, setIndex] = useState(() => Math.max(0, marks.findIndex((mark) => mark.id === startAt)));
  const [reading, setReading] = useState<HitBox | null>(null);
  const active = reading ? marks.find((mark) => mark.id === reading.id) : undefined;
  useArrival(rootRef);

  /** Measured once per layout, on first use. */
  const layout = useCallback(() => {
    layoutRef.current ??= rootRef.current ? measure(rootRef.current, new Set(marks.map((mark) => mark.id))) : { hits: [], words: [] };
    return layoutRef.current;
  }, [marks]);

  const close = useCallback(() => setReading(null), []);

  const read = useCallback((hit: HitBox) => {
    setIndex(marks.findIndex((mark) => mark.id === hit.id));
    setReading((current) => (current && current.id === hit.id && current.left === hit.left && current.top === hit.top ? current : hit));
  }, [marks]);

  // A new width or new marks move everything: measure again and stop pointing at the old place.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let width = root.clientWidth;
    const observer = new ResizeObserver(() => {
      if (root.clientWidth === width) return;
      width = root.clientWidth;
      layoutRef.current = null;
      close();
    });
    observer.observe(root);
    return () => {
      observer.disconnect();
      layoutRef.current = null;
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
    if (!root || !bubbleRef.current || !reading) return;
    const box = root.getBoundingClientRect();
    const docked = box.width < LAYOUT_WIDTH.wide;
    moveBubble(bubbleRef.current, docked, (size) =>
      placeReadout(reading, size, {
        room: {
          left: Math.max(0, -box.left),
          right: Math.min(box.width, document.documentElement.clientWidth - box.left),
          top: -box.top,
          bottom: window.innerHeight - box.top,
        },
        words: layout().words,
        end: box.height,
        docked,
      }),
    );
  }, [reading, layout]);

  function onPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.type === "pointerenter") layoutRef.current = null;
    const root = event.currentTarget;
    const origin = root.getBoundingClientRect();
    // A captured touch keeps its first target, so ask the page what is under the finger now.
    const under = document.elementFromPoint(event.clientX, event.clientY)?.closest<Marked>("[data-mark]");
    const id = under && root.contains(under) ? under.dataset.mark : undefined;
    const exact = under && marks.some((mark) => mark.id === id) ? { id: id as string, ...relativeTo(origin, under.getBoundingClientRect()) } : null;
    const [x, y] = [event.clientX - origin.left, event.clientY - origin.top];
    const hit = exact ?? nearestHit(layout().hits, x, y);
    if (hit) read(hit);
    else close();
  }

  /** Reads the mark at `target`, or the next visible one in the direction of travel. */
  function readIndex(target: number, direction: 1 | -1) {
    for (let i = Math.max(0, Math.min(marks.length - 1, target)); i >= 0 && i < marks.length; i += direction) {
      const hit = layout().hits.find((candidate) => candidate.id === marks[i].id);
      if (hit) return read(hit);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      if (open) event.stopPropagation();
      return close();
    }
    const move = KEYS[event.key];
    if (!move) return;
    event.preventDefault();
    const target = open || event.key === "Home" || event.key === "End" ? move(index, marks.length - 1) : index;
    readIndex(target, target >= index ? 1 : -1);
  }

  return (
    <div
      ref={rootRef}
      className="chart-stage chart-stage--interactive"
      data-dim-others={dimOthers ? "" : undefined}
      data-motion={onLoad ? "run" : undefined}
      onPointerEnter={onPointer}
      onPointerDown={onPointer}
      onPointerMove={onPointer}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch") close();
      }}
    >
      {interactive && marks.length > 1 ? (
        <>
          <div
            className="chart-reader"
            role="slider"
            tabIndex={0}
            aria-label={`Read the chart mark by mark: ${label}`}
            aria-describedby={hintId}
            aria-valuemin={1}
            aria-valuemax={marks.length}
            aria-valuenow={index + 1}
            aria-valuetext={spokenText(marks[Math.min(index, marks.length - 1)])}
            onKeyDown={onKeyDown}
            onFocus={(event) => {
              if (!event.currentTarget.matches(":focus-visible")) return;
              layoutRef.current = null;
              readIndex(index, 1);
            }}
            onBlur={close}
          />
          <p id={hintId} className="sr-only">
            Arrow keys move through {marks.length} marks. Escape closes the reading. {linked ? "A link after the chart leads to the same data as a table." : "The same data is in the table after the chart."}
          </p>
        </>
      ) : null}
      {children}
      {active ? <ReadoutBubble ref={bubbleRef} {...active} /> : null}
    </div>
  );
}
