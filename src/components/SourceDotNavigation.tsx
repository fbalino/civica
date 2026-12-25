"use client";

import { useEffect } from "react";

/** Source dots everywhere, and in a table the figures that open a source card. */
const DOT = ".source-dot[tabindex], table .source-figure";
/** A dot belongs to the nearest of these; its neighbours are one keypress away. */
const GROUP = "table, section, aside, [data-source-dot-group]";
const HINT_ID = "source-dot-keys";

const isShown = (dot: HTMLElement) => dot.getClientRects().length > 0;

function groupOf(dot: HTMLElement): HTMLElement {
  return dot.closest<HTMLElement>(GROUP) ?? document.body;
}

function dotsIn(group: HTMLElement): HTMLElement[] {
  return Array.from(group.querySelectorAll<HTMLElement>(DOT)).filter(
    (dot) => groupOf(dot) === group,
  );
}

function setAttribute(element: HTMLElement, name: string, value: string | null) {
  if (element.getAttribute(name) === value) return;
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}

/** The first dot in the table row that holds a link or button. */
function firstDotInRow(control: HTMLElement): HTMLElement | undefined {
  const row = control.closest<HTMLElement>("tr");
  if (!row) return undefined;
  const group = groupOf(row);
  return Array.from(row.querySelectorAll<HTMLElement>(DOT)).find(
    (dot) => groupOf(dot) === group && isShown(dot),
  );
}

/**
 * Leave one tab stop per group. The stop stays on the dot the reader last
 * used, or in the table row they last reached, while that dot is still shown.
 * Otherwise it is the first shown dot.
 */
function syncTabStops(lastUsed: WeakMap<HTMLElement, HTMLElement>) {
  const groups = new Map<HTMLElement, HTMLElement[]>();
  for (const dot of document.querySelectorAll<HTMLElement>(DOT)) {
    const group = groupOf(dot);
    const dots = groups.get(group);
    if (dots) dots.push(dot);
    else groups.set(group, [dot]);
  }
  for (const [group, dots] of groups) {
    const last = lastUsed.get(group);
    const stop =
      last && dots.includes(last) && isShown(last)
        ? last
        : (dots.find(isShown) ?? dots[0]);
    for (const dot of dots) {
      setAttribute(dot, "tabindex", dot === stop ? "0" : "-1");
      setAttribute(
        dot,
        "aria-describedby",
        dot === stop && dots.length > 1 ? HINT_ID : null,
      );
    }
  }
}

/** The dot an arrow, Home, or End key leads to, or undefined at an edge. */
function destination(
  from: HTMLElement,
  dots: HTMLElement[],
  key: string,
): HTMLElement | undefined {
  const at = dots.indexOf(from);
  const before = dots.slice(0, at).reverse();
  const after = dots.slice(at + 1);
  // In a table, up and down stay in the column.
  const column = from.closest<HTMLTableCellElement>("td, th")?.cellIndex;
  const sameColumn = (dot: HTMLElement) =>
    dot.closest("tr") !== from.closest("tr") &&
    dot.closest<HTMLTableCellElement>("td, th")?.cellIndex === column;
  const inColumn = (candidates: HTMLElement[]) =>
    column === undefined ? candidates : candidates.filter(sameColumn);

  switch (key) {
    case "ArrowLeft":
      return before.find(isShown);
    case "ArrowRight":
      return after.find(isShown);
    case "ArrowUp":
      return inColumn(before).find(isShown);
    case "ArrowDown":
      return inColumn(after).find(isShown);
    case "Home":
      return dots.slice(0, at).find(isShown);
    case "End":
      return after.reverse().find(isShown);
    default:
      return undefined;
  }
}

/**
 * Keyboard access to every `<SourceDot>` on the page, and to every
 * `<SourceCard>` in a table, without one tab stop per value. Each table, section, or aside is one stop; arrow keys, Home, and End
 * move between its dots, and each dot is announced with its full provenance.
 * In a table the stop follows the reader: from a link in row 90, the next Tab
 * reaches row 90's sources. A long list of cards needs `data-source-dot-group`
 * on each card for the same reason.
 *
 * Mounted once in the root layout. Dots are server-rendered as tab stops, so
 * without JavaScript every one of them stays reachable with Tab.
 */
export function SourceDotNavigation() {
  useEffect(() => {
    const lastUsed = new WeakMap<HTMLElement, HTMLElement>();
    const sync = () => syncTabStops(lastUsed);

    // Rows arrive later through navigation, streaming, sorting, and "show all".
    const observer = new MutationObserver((records) => {
      const addsDots = records.some((record) =>
        Array.from(record.addedNodes).some(
          (node) =>
            node instanceof Element &&
            (node.matches(DOT) || node.querySelector(DOT) !== null),
        ),
      );
      if (addsDots) sync();
    });

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const dot = target.matches(DOT) ? target : firstDotInRow(target);
      if (!dot) return;
      const group = groupOf(dot);
      const previous = lastUsed.get(group);
      lastUsed.set(group, dot);
      if (previous !== dot) sync();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      // A layout change can hide the current stop without touching the DOM.
      if (event.key === "Tab") sync();
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      ) {
        return;
      }
      const dot = event.target;
      if (!(dot instanceof HTMLElement) || !dot.matches(DOT)) return;
      const next = destination(dot, dotsIn(groupOf(dot)), event.key);
      if (!next) return;
      event.preventDefault();
      next.focus();
      // The hint was read on the way in; do not repeat it on every move.
      next.removeAttribute("aria-describedby");
    };

    sync();
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      observer.disconnect();
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <span id={HINT_ID} hidden>
      Arrow keys move between the sources in this part of the page.
    </span>
  );
}
