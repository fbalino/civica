"use client";

import { useEffect, useMemo, useRef } from "react";
import { useHiddenEdges } from "@/hooks/useHiddenEdges";
import { useLandedSection } from "@/hooks/useLandedSection";
import { useRevealTarget } from "@/hooks/useRevealTarget";

export interface SectionNavItem {
  id: string;
  label: string;
}

/**
 * The sections of a long page, in one strip that stays at the top edge. Plain
 * anchor links: they work without scripts, and `scroll-padding-top` in base.css
 * leaves room for the strip. The section being read stays in view inside it.
 */
export function SectionNav({ items, label = "On this page" }: {
  items: readonly SectionNavItem[];
  label?: string;
}) {
  const ids = useMemo(() => items.map((item) => item.id), [items]);
  const active = useLandedSection(ids);
  useRevealTarget();
  const trackRef = useRef<HTMLUListElement>(null);
  const { onScroll, attributes } = useHiddenEdges(trackRef);

  useEffect(() => {
    const track = trackRef.current;
    const link = track?.querySelector<HTMLElement>("[aria-current]");
    if (!track || !link) return;
    track.scrollTo({ left: link.offsetLeft - (track.clientWidth - link.offsetWidth) / 2 });
  }, [active]);

  return (
    <nav className="section-nav" aria-label={label}>
      <ul ref={trackRef} className="section-nav__track" onScroll={onScroll} {...attributes}>
        {items.map(({ id, label: text }) => (
          <li key={id}>
            <a href={`#${id}`} aria-current={id === active ? "location" : undefined}>
              {text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
