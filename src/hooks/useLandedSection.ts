"use client";

import { useEffect, useState } from "react";

/** Breathing room below the line where an anchor lands. */
const TOLERANCE_PX = 32;

/**
 * The section the reader is in, for a strip of in-page links docked at the
 * top. It is the last section whose top has reached the line where the
 * browser lands an anchor (the root's `scroll-padding-top`), so following a
 * link in the strip always marks that same link, at any window size. At the
 * end of the page it is the last one, which may be too short to get that far.
 */
export function useLandedSection(ids: ReadonlyArray<string>): string {
  const [current, setCurrent] = useState(ids[0] ?? "");

  useEffect(() => {
    const update = () => {
      const landing = parseFloat(
        getComputedStyle(document.documentElement).scrollPaddingTop,
      );
      const reached = ids.filter((id) => {
        const section = document.getElementById(id);
        return (
          section !== null &&
          section.getBoundingClientRect().top <= landing + TOLERANCE_PX
        );
      });
      const root = document.documentElement;
      const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= root.scrollHeight - 1;
      setCurrent((atEnd ? ids : reached).at(-1) ?? ids[0] ?? "");
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [ids]);

  return current;
}
