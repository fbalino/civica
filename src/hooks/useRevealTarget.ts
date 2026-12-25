"use client";

import { useEffect } from "react";

/** The place a hash names, with every fold around it opened. */
export function revealTarget(id: string): HTMLElement | null {
  const target = id ? document.getElementById(id) : null;
  if (!target) return null;
  let opened = false;
  for (let fold = target.closest("details"); fold; fold = fold.parentElement?.closest("details") ?? null) {
    opened ||= !fold.open;
    fold.open = true;
  }
  if (opened) target.scrollIntoView();
  return target;
}

const idOf = (hash: string) => {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return "";
  }
};

/**
 * A link to something inside a folded part of a document opens that part.
 * Browsers do this when they load an address or find text; a link followed by
 * the router skips it.
 */
export function useRevealTarget() {
  useEffect(() => {
    const reveal = () => revealTarget(idOf(location.hash));
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href*='#']") : null;
      if (link && link.origin === location.origin && link.pathname === location.pathname) {
        const id = idOf(link.hash);
        // After the router has moved, so its own scroll does not undo this one.
        requestAnimationFrame(() => revealTarget(id));
      }
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", reveal);
      document.removeEventListener("click", onClick);
    };
  }, []);
}
