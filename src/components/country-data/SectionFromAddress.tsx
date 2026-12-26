"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { safeHashId } from "@/lib/ui/hash";

/**
 * Takes an older address to what it named. `?section=` goes to that section:
 * new links use `#`, which the browser follows by itself. A section that has
 * moved to another page is opened there; without scripts its address still ends
 * at the link that leads to it. Read here and not on the server, so every
 * visitor shares one cached page (PLT-033).
 */
export function SectionFromAddress({ ids, moved }: {
  ids: readonly string[];
  /** Where sections of the past stand now, by id. */
  moved: Readonly<Record<string, string>>;
}) {
  const router = useRouter();
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("section");
    const section = safeHashId(window.location.hash) || asked;
    if (section && Object.hasOwn(moved, section)) {
      router.replace(moved[section]);
      return;
    }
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
  }, [ids, moved, router]);
  return null;
}
