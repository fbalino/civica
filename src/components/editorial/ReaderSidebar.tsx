"use client";

import { useEffect, useMemo, useRef } from "react";
import { useHiddenEdges } from "@/hooks/useHiddenEdges";
import { useLandedSection } from "@/hooks/useLandedSection";
import { revealTarget, useRevealTarget } from "@/hooks/useRevealTarget";
import { CountrySearchCombobox, type CountrySearchOption } from "@/components/CountrySearchCombobox";

export interface ReaderSidebarItem {
  id: string;
  label: string;
  /** The first of a group says its name, for a document with more parts than a reader can scan. */
  group?: string;
}

interface ReaderSidebarProps {
  items: ReadonlyArray<ReaderSidebarItem>;
  countries?: ReadonlyArray<CountrySearchOption>;
  countryPathPrefix?: string;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  className?: string;
}

export function ReaderSidebar({
  items,
  countries = [],
  countryPathPrefix = "/country",
  searchPlaceholder = "Jump to country...",
  searchAriaLabel = "Jump to a country",
  className,
}: ReaderSidebarProps) {
  const ids = useMemo(() => items.map((i) => i.id), [items]);
  const active = useLandedSection(ids);
  useRevealTarget();
  // A list longer than its rail, or a sliding row on a phone: it fades where there is more, and keeps the current entry in sight.
  const listRef = useRef<HTMLOListElement>(null);
  const { onScroll, attributes } = useHiddenEdges(listRef, { down: true });
  useEffect(() => {
    const list = listRef.current;
    const link = list?.querySelector<HTMLElement>(".is-active");
    if (!list || !link) return;
    // Only the list moves. Bringing the link into view itself could scroll the page under the reader.
    const [frame, entry] = [list.getBoundingClientRect(), link.getBoundingClientRect()];
    list.scrollBy({
      left: entry.left - frame.left - (frame.width - entry.width) / 2,
      top: entry.top - frame.top - (frame.height - entry.height) / 2,
    });
  }, [active]);

  return (
    <aside
      aria-label="Page sections"
      className={`reader-sidebar${className ? ` ${className}` : ""}`}
      {...attributes}
    >
      {countries.length > 0 ? (
        <CountrySearchCombobox
          countries={countries}
          placeholder={searchPlaceholder}
          countryPathPrefix={countryPathPrefix}
          ariaLabel={searchAriaLabel}
        />
      ) : null}
      {/* Not a heading: the sidebar comes before the page's own <h1>. */}
      <p className="reader-sidebar-title">On this page</p>
      <ol ref={listRef} className="reader-sidebar-list" onScroll={onScroll}>
        {items.map((item) => {
          const isActive = item.id === active;
          return (
            <li key={item.id}>
              {item.group ? <p className="reader-sidebar-group">{item.group}</p> : null}
              <a
                href={`#${item.id}`}
                className={`reader-sidebar-link${isActive ? " is-active" : ""}`}
                onClick={(e) => {
                  // Only intercept a plain left-click. Modifier/middle clicks
                  // (open-in-new-tab, new-window, download) keep native behavior.
                  if (
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  const el = revealTarget(item.id);
                  if (!el) return;
                  e.preventDefault();
                  el.scrollIntoView({ behavior: "instant" });
                  history.replaceState(null, "", `#${item.id}`);
                }}
              >
                {item.label}
              </a>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
