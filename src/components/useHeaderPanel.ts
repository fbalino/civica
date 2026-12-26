"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

import { safeHashId } from "@/lib/ui/hash";

/** Everything a full-height panel covers. */
const COVERED = "#main-content, .site-footer";

/** Move focus to a page section without scrolling or leaving it focusable. */
function focusSection(section: HTMLElement) {
  if (!section.hasAttribute("tabindex")) {
    section.setAttribute("tabindex", "-1");
    section.addEventListener("blur", () => section.removeAttribute("tabindex"), { once: true });
  }
  section.focus({ preventScroll: true });
}

/**
 * A panel that opens under the header from a button in it: the phone menu and
 * the search. It closes on Escape, on arriving at another page, and on
 * following a link within this one, which then gets the focus. `covers` says
 * the panel hides the page, which is then out of reach and does not scroll.
 * One that hides only part of it closes when the focus goes on into the page,
 * so that it never lies over what the reader is on.
 */
export function useHeaderPanel({ covers = false }: { covers?: boolean } = {}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Arriving at another page closes it for good: Back must not open it again.
  const [seenOn, setSeenOn] = useState(pathname);
  if (seenOn !== pathname) {
    setSeenOn(pathname);
    setOpen(false);
  }
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // An open list of results takes the first Escape for itself.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    // Not on leaving the window: nothing in the page takes the focus then.
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Node;
      if (!covers && !panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.("a");
      if (!link || !panelRef.current?.contains(link) || link.target) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (link.origin !== location.origin || link.pathname !== location.pathname) return;
      setOpen(false);
      const section = link.hash ? document.getElementById(safeHashId(link.hash)) : null;
      // After the page behind the panel is reachable again.
      requestAnimationFrame(() => (section ? focusSection(section) : buttonRef.current?.focus()));
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("click", onClick);
    };
  }, [open, covers]);

  useEffect(() => {
    if (!open || !covers) return;
    const covered = [...document.querySelectorAll<HTMLElement>(COVERED)];
    // The root, not the body: `html` clips its own overflow, so nothing set on the body reaches the viewport.
    const page = document.documentElement;
    const overflow = page.style.overflow;
    covered.forEach((element) => (element.inert = true));
    page.style.overflow = "hidden";
    return () => {
      covered.forEach((element) => (element.inert = false));
      page.style.overflow = overflow;
    };
  }, [open, covers]);

  return {
    open,
    toggle: () => (open ? close() : setOpen(true)),
    show: () => setOpen(true),
    buttonRef,
    panelRef,
  };
}
