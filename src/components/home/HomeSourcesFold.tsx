"use client";

import type { ReactNode } from "react";

import { Disclosure } from "@/components/editorial/Disclosure";
import { useRevealTarget } from "@/hooks/useRevealTarget";

/**
 * Keeps the full sources and calculations list one press away while opening it
 * automatically whenever a reader follows any numbered footnote mark on the page.
 */
export function HomeSourcesFold({ meta, children }: { meta: string; children: ReactNode }) {
  useRevealTarget();
  return (
    <Disclosure look="row" summary="Sources and calculations" meta={meta}>
      {children}
    </Disclosure>
  );
}
