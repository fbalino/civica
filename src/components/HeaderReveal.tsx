"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** How far the reader goes back up before the header returns, and down before it leaves. */
const UP_PX = 24;
const DOWN_PX = 12;
/** A finger has to travel this far before it counts as a scroll and not a tap. */
const DRAG_PX = 8;
/** Scroll events this close to the reader's input, or to each other, are still theirs: momentum, smooth keys. */
const CARRY_MS = 200;

const UP_KEYS = new Set(["ArrowUp", "PageUp", "Home"]);
/** Where a press or a key scrolls something other than the reader's place. */
const NOT_A_SCROLL = "input, textarea, select, [contenteditable], .thumb-index";

/**
 * Brings the header back as soon as the reader scrolls up, and lets it leave
 * when they scroll down. It only writes `data-header` on the root; base.css
 * publishes the height that then shows and chrome.css moves what is docked.
 *
 * - no attribute: the header stands in the page, as without scripts.
 * - "parked": out of sight above the window, placed there at once.
 * - "shown": at the top edge.
 * - "away": out of sight again, having slid there.
 *
 * Only the reader's own scrolling brings it back. A jump the site makes (a
 * section link, the section index, "back to top") leaves it where it is.
 */
export function HeaderReveal() {
  const pathname = usePathname();
  const settleRef = useRef<() => void>(() => {});

  useEffect(() => {
    const root = document.documentElement;
    const header = document.getElementById("site-header");
    if (!header) return;

    let height = header.offsetHeight;
    let limit = root.scrollHeight - window.innerHeight;
    // Never past either end, so that the bounce there is not read as a scroll.
    const place = () => Math.max(0, Math.min(window.scrollY, limit));
    let last = place();
    let turn = last;
    let readerAt = -CARRY_MS;
    let fingerY: number | null = null;

    const state = () => root.dataset.header;
    const set = (next?: "parked" | "shown" | "away") => {
      if (state() === next) return;
      if (next) root.dataset.header = next;
      else delete root.dataset.header;
    };
    const inUse = () => header.querySelector('[aria-expanded="true"], :focus-visible') !== null;
    const covered = () => document.querySelector("dialog[open], .popover") !== null;
    const park = () => {
      if (!inUse()) set(place() > height ? "parked" : undefined);
    };
    const settle = () => {
      last = turn = place();
      readerAt = -CARRY_MS;
      park();
    };
    settleRef.current = settle;

    const onScroll = () => {
      const y = place();
      const now = performance.now();
      const theirs = now - readerAt < CARRY_MS;
      if (theirs) readerAt = now;
      const up = y < last;
      // A change of direction starts a new count. So does a scroll up that is not the reader's.
      if (up ? last > turn || !theirs : last < turn) turn = last;
      if (up && !theirs) turn = y;
      last = y;

      const current = state();
      if (y <= 0) set();
      else if (up) {
        if (current !== "shown" && y <= height) set();
        else if (current !== "shown" && turn - y >= UP_PX && !covered()) set("shown");
      } else if (inUse()) set("shown");
      else if (current === "shown") {
        if (y - turn >= DOWN_PX && !covered()) set(y > height ? "away" : undefined);
      } else if (!current && y > height) set("parked");
    };

    const reader = () => {
      readerAt = performance.now();
    };
    const elsewhere = (target: EventTarget | null) => target instanceof Element && target.closest(NOT_A_SCROLL) !== null;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY < 0 && !event.ctrlKey && !elsewhere(event.target)) reader();
    };
    // The highest point the finger has reached since it last turned.
    const onTouchStart = (event: TouchEvent) => {
      fingerY = elsewhere(event.target) ? null : event.touches[0].clientY;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (fingerY === null) return;
      const y = event.touches[0].clientY;
      // A finger going down takes the page back up.
      if (y - fingerY > DRAG_PX) reader();
      fingerY = Math.min(fingerY, y);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if ((UP_KEYS.has(event.key) || (event.key === " " && event.shiftKey)) && !elsewhere(event.target)) reader();
    };
    // Before the browser makes the jump, so that the target lands under what will show.
    const onClick = (event: MouseEvent) => {
      readerAt = -CARRY_MS;
      const link = (event.target as Element).closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || !link.hash || link.target) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (link.origin !== location.origin || link.pathname !== location.pathname) return;
      set(place() > height ? "parked" : undefined);
    };
    const onFocusIn = () => {
      if (header.querySelector(":focus-visible")) set("shown");
    };
    const measure = () => {
      height = header.offsetHeight;
      limit = root.scrollHeight - window.innerHeight;
    };

    const watch = new ResizeObserver(measure);
    watch.observe(document.body);
    const passive = { passive: true } as const;
    window.addEventListener("scroll", onScroll, passive);
    window.addEventListener("resize", measure, passive);
    window.addEventListener("wheel", onWheel, passive);
    window.addEventListener("touchstart", onTouchStart, passive);
    window.addEventListener("touchmove", onTouchMove, passive);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("popstate", settle);
    document.addEventListener("click", onClick, true);
    header.addEventListener("focusin", onFocusIn);
    park();
    return () => {
      watch.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("popstate", settle);
      document.removeEventListener("click", onClick, true);
      header.removeEventListener("focusin", onFocusIn);
      set();
    };
  }, []);

  // Another page starts with the header out of the way, wherever it opens.
  useEffect(() => settleRef.current(), [pathname]);

  return null;
}
