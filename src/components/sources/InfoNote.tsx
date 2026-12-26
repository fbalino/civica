"use client";

import type { ReactNode } from "react";

import { Disclosure } from "@/components/editorial/Disclosure";
import { Popover } from "@/components/editorial/Popover";
import "./sources.css";

export interface InfoNoteProps {
  /** Names the button for screen readers, the card at its top, and the disclosure without scripts. */
  label: string;
  /** Notes, definitions, calculations, and method links held one press away. */
  children: ReactNode;
}

/**
 * An icon button that opens notes, definitions, and calculations in a Popover
 * (a Sheet on a phone). Without scripts it works as a Disclosure, and on paper
 * its contents print in full.
 */
export function InfoNote({ label, children }: InfoNoteProps) {
  return (
    <span className="info-note">
      <Popover
        label={label}
        triggerLabel={label}
        triggerClassName="info-note__trigger"
        trigger={
          <span className="info-note__glyph" aria-hidden="true">
            i
          </span>
        }
      >
        <div className="info-note__body">{children}</div>
      </Popover>
      <Disclosure look="line" className="info-note__static" summary={label}>
        <div className="info-note__body">{children}</div>
      </Disclosure>
    </span>
  );
}
