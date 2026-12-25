"use client";

import { useLayoutEffect, type RefObject } from "react";

import { placeFloating, type Side } from "@/lib/ui/placement";

const MARGIN = 8;

/** The strips a page may dock at the top, as in styles/base.css. */
const DOCKED = "[data-docked], .section-nav:not(.section-nav--static), .factbook-sticky-country-search";

/** Where the free part of the window starts: under the strip, once it is stuck. */
function windowTop(): number {
  const strip = document.querySelector(DOCKED)?.getBoundingClientRect();
  return strip && strip.top <= 1 ? Math.max(0, strip.bottom) : 0;
}

/**
 * Keeps a floating surface beside its anchor while it is open. The position is
 * written to the element itself (`left`, `top`, `--room`, `--origin`), so
 * scrolling never re-renders its contents.
 */
export function useAnchored(
  anchorRef: RefObject<HTMLElement | null>,
  surfaceRef: RefObject<HTMLElement | null>,
  { open, sides, align }: { open: boolean; sides: readonly Side[]; align: "center" | "start" },
) {
  const order = sides.join(" ");
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const surface = surfaceRef.current;
    if (!open || !anchor || !surface) return;
    // The part that scrolls when the surface is cut: count what it hides.
    const scroller = surface.querySelector<HTMLElement>("[data-scroller]") ?? surface;
    const place = (event?: Event) => {
      if (event?.target instanceof Node && event.target !== document && surface.contains(event.target)) return;
      const { clientWidth, clientHeight } = document.documentElement;
      const placed = placeFloating({
        anchor: anchor.getBoundingClientRect(),
        size: { width: surface.offsetWidth, height: surface.offsetHeight - scroller.clientHeight + scroller.scrollHeight },
        bounds: { left: MARGIN, top: windowTop() + MARGIN, right: clientWidth - MARGIN, bottom: clientHeight - MARGIN },
        sides: order.split(" ") as Side[],
        align,
        current: surface.dataset.side as Side | undefined,
      });
      surface.dataset.side = placed.side;
      surface.style.left = `${placed.left}px`;
      surface.style.top = `${placed.top}px`;
      surface.style.setProperty("--room", `${placed.room}px`);
      surface.style.setProperty("--origin", `${placed.originX}px ${placed.originY}px`);
      surface.toggleAttribute("data-cut", scroller.scrollHeight - scroller.clientHeight > 1);
      surface.dataset.placed = "";
    };
    place();
    const observer = new ResizeObserver(() => place());
    observer.observe(surface);
    addEventListener("scroll", place, { capture: true, passive: true });
    addEventListener("resize", place);
    return () => {
      observer.disconnect();
      removeEventListener("scroll", place, { capture: true });
      removeEventListener("resize", place);
    };
  }, [anchorRef, surfaceRef, open, order, align]);
}

/** Where a surface is mounted: a modal dialog makes the rest of the page inert. */
export function floatingRoot(anchor: HTMLElement | null): HTMLElement {
  return anchor?.closest("dialog") ?? document.body;
}
