"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";

/**
 * Which ends of a sideways scroller have more behind them, for fading those
 * edges. With `down` a scroller may move either way, for a list that is a
 * column on a wide page and a row on a phone.
 */
export function useHiddenEdges(ref: RefObject<HTMLElement | null>, { down = false }: { down?: boolean } = {}) {
  const [hidden, setHidden] = useState({ before: false, after: false });
  const watch = useCallback(() => {
    const scroller = ref.current;
    if (!scroller) return;
    const before = scroller.scrollLeft > 4 || (down && scroller.scrollTop > 4);
    const after =
      scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 4 ||
      (down && scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 4);
    setHidden((current) => (current.before === before && current.after === after ? current : { before, after }));
  }, [ref, down]);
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
