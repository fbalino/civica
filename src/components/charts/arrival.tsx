"use client";

import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

import { useInteractive } from "./interactive";

/**
 * Lets a drawing build itself once, the first time it is properly in view. The
 * server sends it finished; `data-motion` says where it is: "wait" before it is
 * seen, "run" while it draws, and nothing after. What moves, and when, is in
 * charts.css: a mark's `--at`, from 0 to 1, is its place in the figure's order,
 * so a figure takes about a second however many marks it has.
 *
 * A figure that is already on screen when scripts start stays as it is: it has
 * been seen. One that opens a page can animate from its first frame instead,
 * with `arrival="on-load"` on `ChartFigure`. With reduced motion a drawing is
 * never held back: only one that arrives with its page fades in.
 */
export function useArrival(ref: RefObject<HTMLElement | null>) {
  // Read at the first render: true when the page was already running, as after a link inside the site.
  const enteredLive = useRef(useInteractive());
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || !("IntersectionObserver" in window) || !root.getAnimations) return;
    const settle = () => {
      delete root.dataset.motion;
    };
    const play = () => {
      root.dataset.motion = "run";
      const drawing = root.getAnimations({ subtree: true }).filter((animation) => animation instanceof CSSAnimation);
      void Promise.allSettled(drawing.map((animation) => animation.finished)).then(settle);
    };
    if (root.dataset.motion === "run") {
      play();
      return settle;
    }
    const inSight = () => {
      const { top, bottom } = root.getBoundingClientRect();
      return top < window.innerHeight && bottom > 0;
    };
    // Folded away: it holds no animation until the reader opens it, however many there are.
    const folded = root.closest<HTMLDetailsElement>("details:not([open])");
    if (folded) {
      const opened = () => {
        if (inSight()) play();
      };
      folded.addEventListener("toggle", opened, { once: true });
      return () => {
        folded.removeEventListener("toggle", opened);
        settle();
      };
    }
    if (inSight()) {
      if (enteredLive.current) play();
      return settle;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    root.dataset.motion = "wait";
    const observer = new IntersectionObserver(
      ([entry]) => {
        const enough = entry.intersectionRatio >= 0.35 || entry.intersectionRect.height >= window.innerHeight * 0.4;
        if (!entry.isIntersecting || !enough) return;
        observer.disconnect();
        play();
      },
      { threshold: [0, 0.1, 0.2, 0.35, 0.5, 0.75] },
    );
    observer.observe(root);
    const finish = () => {
      observer.disconnect();
      settle();
    };
    window.addEventListener("beforeprint", finish);
    return () => {
      window.removeEventListener("beforeprint", finish);
      finish();
    };
  }, [ref]);
}

/** A drawing nobody can point at. Also wraps a table of sparklines, so that they draw together. */
export function ChartArrival({ className, onLoad = false, children }: { className?: string; onLoad?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useArrival(ref);
  return <div ref={ref} className={className} data-motion={onLoad ? "run" : undefined}>{children}</div>;
}
