"use client";

import { useEffect } from "react";

import { safeHashId } from "@/lib/ui/hash";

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

export function useRevealTarget() {
  useEffect(() => {
    const reveal = () => revealTarget(safeHashId(location.hash));
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href*='#']") : null;
      if (link && link.origin === location.origin && link.pathname === location.pathname) {
        const id = safeHashId(link.hash);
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
