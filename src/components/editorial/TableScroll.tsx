"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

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
 * keys scroll it in every browser. A table that fits adds no tab stop and no
 * landmark.
 */
export function TableScroll({
  wrap = false,
  children,
}: {
  /** Let cells wrap to the column instead of holding their natural width. */
  wrap?: boolean;
  children: ReactNode;
}) {
  const areaRef = useRef<HTMLDivElement>(null);
  /** The region's name while the table overflows, otherwise null. */
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const observer = new ResizeObserver(() => {
      setName(area.scrollWidth > area.clientWidth ? describeTable(area) : null);
    });
    observer.observe(area);
    if (area.firstElementChild) observer.observe(area.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={areaRef}
      className={`editorial-table-scroll${wrap ? " editorial-table-scroll--wrap" : ""}`}
      {...(name === null
        ? {}
        : { role: "region", "aria-label": name, tabIndex: 0 })}
    >
      {children}
    </div>
  );
}
