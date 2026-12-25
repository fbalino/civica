"use client";

import { useMemo } from "react";

import { PlaceBar } from "@/components/editorial/PlaceBar";
import { useReadingPosition } from "@/hooks/useReadingPosition";

/** The way between the sections on a phone, where the tabs at the edge of the page are only a picture. */
export function SectionSheet({ sections }: { sections: readonly { id: string; label: string; says: string }[] }) {
  const ids = useMemo(() => sections.map(({ id }) => id), [sections]);
  const current = useReadingPosition(ids);
  return (
    <PlaceBar place={sections.find(({ id }) => id === current)?.label ?? "Sections"} label="Sections">
      <ol className="data-sheet">
        {sections.map(({ id, label, says }) => (
          <li key={id}>
            <a href={`#${id}`} data-close="" aria-current={id === current ? "location" : undefined}>
              <b>{label}</b>
              <span>{says}</span>
            </a>
          </li>
        ))}
      </ol>
    </PlaceBar>
  );
}
