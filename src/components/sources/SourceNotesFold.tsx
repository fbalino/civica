"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { Disclosure } from "@/components/editorial/Disclosure";
import { useRevealTarget } from "@/hooks/useRevealTarget";

/**
 * Folds the page's sources once on a phone. The server sends them open, so
 * without scripts every mark still leads to its note. A mark that is pressed,
 * or an address that names a note, opens the list again.
 */
export function SourceNotesFold({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const fold = ref.current;
    if (fold && window.matchMedia("(max-width: 767px)").matches) fold.open = false;
  }, []);
  useRevealTarget();
  return (
    <Disclosure ref={ref} look="line" className="source-notes-fold" summary="Every source and calculation on this page" open>
      {children}
    </Disclosure>
  );
}
