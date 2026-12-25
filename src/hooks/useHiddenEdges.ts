"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";

/** Which ends of a scroller have more behind them, sideways or down, for fading those edges. */
export function useHiddenEdges(ref: RefObject<HTMLElement | null>) {
  const [hidden, setHidden] = useState({ before: false, after: false });
  const watch = useCallback(() => {
    const scroller = ref.current;
    if (!scroller) return;
    const before = scroller.scrollLeft > 4 || scroller.scrollTop > 4;
    const after =
      scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 4 || scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 4;
    setHidden((current) => (current.before === before && current.after === after ? current : { before, after }));
  }, [ref]);
  useEffect(() => {
    const scroller = ref.current;
    if (!scroller) return;
    const observer = new ResizeObserver(watch);
    observer.observe(scroller);
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
    return () => observer.disconnect();
  }, [ref, watch]);
  return {
    onScroll: watch,
    attributes: { "data-hidden-before": hidden.before ? "" : undefined, "data-hidden-after": hidden.after ? "" : undefined },
  };
}
