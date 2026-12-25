"use client";

import { useRef, type ReactNode } from "react";

import { useHiddenEdges } from "@/hooks/useHiddenEdges";

/** A control wider than a phone slides under the finger, and fades where there is more of it. */
export function ControlStrip({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { onScroll, attributes } = useHiddenEdges(ref);
  return <div ref={ref} className="world-strip" onScroll={onScroll} {...attributes}>{children}</div>;
}
