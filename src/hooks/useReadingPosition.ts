"use client";

import { useEffect, useState } from "react";

/** Breathing room below the line where an anchor lands. */
const TOLERANCE_PX = 32;

/**
 * Where the reader is in a long text: the last of `ids` whose top has reached
 * the line where the browser lands an anchor. The ids must follow one another
 * down the page. It looks at a handful of them, however many there are, so a
 * constitution with two thousand articles scrolls as freely as a short one.
 * Null above the first.
 */
export function useReadingPosition(ids: readonly string[]): string | null {
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + TOLERANCE_PX;
      let [low, high] = [0, ids.length];
      while (low < high) {
        const middle = (low + high) >> 1;
        const top = document.getElementById(ids[middle])?.getBoundingClientRect().top ?? Infinity;
        if (top <= line) low = middle + 1;
        else high = middle;
      }
      setCurrent(low === 0 ? null : ids[low - 1]);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [ids]);

  return current;
}
