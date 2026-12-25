"use client";

import { List } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "./Button";
import { Sheet } from "./Sheet";
import "./place-bar.css";

export interface PlaceBarProps {
  /** Where the reader is: "Leaders", "Chapter III". */
  place: string;
  /** Names the sheet, and what the bar opens: "Sections". */
  label: string;
  /** The way to every other place, as links. A link marked `data-close` closes the sheet. */
  children: ReactNode;
  /** Told when the sheet opens, to bring the reader's place into view in it. */
  onOpen?: () => void;
}

/**
 * On a phone, the way through a long page: a bar that stays at the top with
 * the name of the place being read, and opens a sheet of all the others. The
 * contents are only made when it opens. A wider page has room for them beside
 * the text, and does not show it.
 */
export function PlaceBar({ place, label, children, onOpen }: PlaceBarProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="place-bar">
        <Button
          variant="quiet"
          aria-haspopup="dialog"
          onClick={() => {
            setOpen(true);
            if (onOpen) requestAnimationFrame(onOpen);
          }}
        >
          <List aria-hidden focusable="false" />
          <span>{place}</span>
          <span className="sr-only">, open: {label}</span>
        </Button>
      </div>
      <Sheet label={label} open={open} onClose={() => setOpen(false)}>
        {children}
      </Sheet>
    </>
  );
}
