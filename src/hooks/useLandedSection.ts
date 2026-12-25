"use client";

import { useEffect, useState } from "react";

/** Breathing room below the line where an anchor lands. */
const TOLERANCE_PX = 32;

/**
 * The section the reader is in, for a bar of in-page links docked under the
 * header. It is the last section whose top has reached the line where the
 * browser lands an anchor (the root's `scroll-padding-top`), so following a
 * link in the bar always marks that same link, at any window size.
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
      setCurrent(reached.at(-1) ?? ids[0] ?? "");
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
