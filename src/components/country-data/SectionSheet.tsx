"use client";

import { List } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/editorial/Button";
import { Sheet } from "@/components/editorial/Sheet";
import { useReadingPosition } from "@/hooks/useReadingPosition";

/**
 * The way between the sections on a phone, where the tabs at the edge of the
 * page are only a picture: a bar that names the section being read and opens
 * the list of them all.
 */
export function SectionSheet({ sections }: { sections: readonly { id: string; label: string; says: string }[] }) {
  const ids = useMemo(() => sections.map(({ id }) => id), [sections]);
  const current = useReadingPosition(ids);
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="data-bar">
        <Button variant="quiet" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <List aria-hidden focusable="false" />
          <span>{sections.find(({ id }) => id === current)?.label ?? "Sections"}</span>
          <span className="sr-only">, open the list of sections</span>
        </Button>
      </div>
      <Sheet label="Sections" open={open} onClose={() => setOpen(false)}>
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
      </Sheet>
    </>
  );
}
