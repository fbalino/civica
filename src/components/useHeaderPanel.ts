"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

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
 */
export function useHeaderPanel({ covers = false }: { covers?: boolean } = {}) {
  const pathname = usePathname();
  // The page the panel was opened on: arriving at another one closes it.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpenedOn(null);
    buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // An open list of results takes the first Escape for itself.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setOpenedOn(null);
      buttonRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpenedOn(null);
    };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.("a");
      if (!link || !panelRef.current?.contains(link) || link.target) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (link.origin !== location.origin || link.pathname !== location.pathname) return;
      setOpenedOn(null);
      const section = link.hash ? document.getElementById(decodeURIComponent(link.hash.slice(1))) : null;
      // After the page behind the panel is reachable again.
      requestAnimationFrame(() => (section ? focusSection(section) : buttonRef.current?.focus()));
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("click", onClick);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !covers) return;
    const covered = [...document.querySelectorAll<HTMLElement>(COVERED)];
    const overflow = document.body.style.overflow;
    covered.forEach((element) => (element.inert = true));
    document.body.style.overflow = "hidden";
    return () => {
      covered.forEach((element) => (element.inert = false));
      document.body.style.overflow = overflow;
    };
  }, [open, covers]);

  return {
    open,
    toggle: () => (open ? close() : setOpenedOn(pathname)),
    show: () => setOpenedOn(pathname),
    buttonRef,
    panelRef,
  };
}
