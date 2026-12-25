"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { useHiddenEdges } from "@/hooks/useHiddenEdges";

/**
 * Name a scroll area after its table: the caption, else the heading above it
 * and its column headers.
 */
function describeTable(area: HTMLElement): string {
  const text = (element: Element | null | undefined) =>
    element?.textContent?.trim() ?? "";
  const caption = text(area.querySelector("caption"));
  if (caption) return caption;
  const headings = area
    .closest("section, main")
    ?.querySelectorAll("h1, h2, h3, h4");
  const heading = Array.from(headings ?? [])
    .filter(
      (candidate) =>
        candidate.compareDocumentPosition(area) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    )
    .at(-1);
  const headers = Array.from(area.querySelectorAll("thead th"), text)
    .filter(Boolean)
    .join(", ");
  return [text(heading) || "Table", headers].filter(Boolean).join(": ");
}

/**
 * The one wrapper for a table that may be wider than its column. While the
 * table overflows, the wrapper is a named region in the tab order, so arrow
 * keys scroll it in every browser, its first column stays in view, and the
 * edge with more behind it fades. A table that fits adds no tab stop and no
 * landmark, and its headings stay at the top of the window instead.
 */
export function TableScroll({ children }: { children: ReactNode }) {
  const areaRef = useRef<HTMLDivElement>(null);
  const edges = useHiddenEdges(areaRef);
  /** The region's name while the table overflows; null while it fits; unknown before scripts. */
  const [name, setName] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const observer = new ResizeObserver(() => {
      const table = area.firstElementChild;
      setName(table && table.getBoundingClientRect().width > area.clientWidth + 1 ? describeTable(area) : null);
    });
    observer.observe(area);
    if (area.firstElementChild) observer.observe(area.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={areaRef}
      className="table-scroll"
      data-fits={name === null ? "" : undefined}
      onScroll={edges.onScroll}
      {...edges.attributes}
      {...(name ? { role: "region", "aria-label": name, tabIndex: 0 } : {})}
    >
      {children}
    </div>
  );
}
