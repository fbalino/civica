"use client";

import { useEffect } from "react";

/**
 * Takes an address with `?section=` to that section. New links use `#`, which
 * the browser follows by itself. Read here and not on the server, so every
 * visitor shares one cached page (PLT-033).
 */
export function SectionFromAddress({ ids }: { ids: readonly string[] }) {
  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get("section");
    if (window.location.hash || !section || !ids.includes(section)) return;
    const go = () => document.getElementById(section)?.scrollIntoView();
    go();
    if (document.readyState === "complete") return;
    // Pictures above it can still push it down; a reader who has moved on is left alone.
    const at = window.scrollY;
    const again = () => {
      if (Math.abs(window.scrollY - at) < 200) go();
    };
    window.addEventListener("load", again, { once: true });
    return () => window.removeEventListener("load", again);
  }, [ids]);
  return null;
}
