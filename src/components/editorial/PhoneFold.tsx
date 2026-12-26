"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { useRevealTarget } from "@/hooks/useRevealTarget";
import { Disclosure } from "./Disclosure";

/**
 * A list that stands open on a wide page and waits behind a line of words on a
 * phone. The server sends it open, so without scripts nothing is hidden and
 * every link into it still lands. A link or an address that names something
 * inside opens it again, and so does a window that becomes wide, where there
 * is no line to open it with.
 */
export function PhoneFold({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const fold = ref.current;
    if (!fold) return;
    const phone = window.matchMedia("(max-width: 767px)");
    if (phone.matches) fold.open = false;
    const openWhenWide = () => {
      if (!phone.matches) fold.open = true;
    };
    phone.addEventListener("change", openWhenWide);
    return () => phone.removeEventListener("change", openWhenWide);
  }, []);
  useRevealTarget();
  return (
    <Disclosure ref={ref} look="line" className="disclosure--phone" summary={summary} open>
      {children}
    </Disclosure>
  );
}
