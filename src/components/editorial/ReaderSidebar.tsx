"use client";

import { useEffect, useMemo, useRef } from "react";
import { useHiddenEdges } from "@/hooks/useHiddenEdges";
import { useActiveSection } from "@/hooks/useActiveSection";
import { CountrySearchCombobox, type CountrySearchOption } from "@/components/CountrySearchCombobox";

export interface ReaderSidebarItem {
  id: string;
  label: string;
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
  const active = useActiveSection(ids);
  // On a phone the list is one sliding row: it fades where there is more, and keeps the current entry in sight.
  const listRef = useRef<HTMLOListElement>(null);
  const { onScroll, attributes } = useHiddenEdges(listRef);
  useEffect(() => {
    const list = listRef.current;
    const link = list?.querySelector<HTMLElement>(".is-active");
    if (!list || !link || list.scrollWidth <= list.clientWidth) return;
    list.scrollTo({ left: link.offsetLeft - (list.clientWidth - link.offsetWidth) / 2 });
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
                  e.preventDefault();
                  const el = document.getElementById(item.id);
                  if (!el) return;
                  const top =
                    el.getBoundingClientRect().top + window.scrollY - (56 + 16);
                  window.scrollTo({
                    top,
                    behavior: "instant" as ScrollBehavior,
                  });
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
