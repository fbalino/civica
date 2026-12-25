"use client";

import { useState } from "react";

import { Button } from "@/components/editorial/Button";
import { Popover } from "@/components/editorial/Popover";
import { Sheet, type SheetProps } from "@/components/editorial/Sheet";

export function PopoverDemo({ hover = false, long = false }: { hover?: boolean; long?: boolean }) {
  return (
    <Popover
      label="Where this figure comes from"
      hover={hover}
      triggerClassName="btn btn--secondary btn--sm"
      trigger={hover ? "Rest here, or press" : long ? "A long card" : "Press"}
    >
      <p>The World Bank publishes this figure each July, for the year before.</p>
      {long ? (
        <ol>
          {Array.from({ length: 30 }, (_, year) => (
            <li key={year}>Release of {1996 + year}</li>
          ))}
        </ol>
      ) : null}
      <p>
        <a href="/methodology">How Civica chooses a source</a>
      </p>
      <Button variant="text" size="sm" data-close>
        Done
      </Button>
    </Popover>
  );
}

export function SheetDemo({ side }: { side: NonNullable<SheetProps["side"]> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        Open {side}
      </Button>
      <Sheet label="Filters" side={side} open={open} onClose={() => setOpen(false)}>
        <p>Everything behind this sheet is out of reach until it closes.</p>
        <PopoverDemo />
      </Sheet>
    </>
  );
}
