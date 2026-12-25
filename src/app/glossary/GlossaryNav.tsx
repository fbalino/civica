"use client";

import { useMemo } from "react";
import { useLandedSection } from "@/hooks/useLandedSection";
import { ALPHABET } from "@/lib/data/glossary";

interface GlossaryNavProps {
  /** Uppercase letters that have at least one term (anchor targets exist). */
  activeLetters: string[];
}

/**
 * Sticky A–Z index strip with scroll-spy. Active letters link to their
 * `#letter-X` group anchor; unused letters render dimmed and inert. As the
 * reader scrolls, the strip highlights the letter group nearest the top.
 *
 * Letters are plain anchors; `scroll-padding-top` on the root (styles/base.css)
 * lands the group heading just below the two sticky bars.
 */
export function GlossaryNav({ activeLetters }: GlossaryNavProps) {
  const present = new Set(activeLetters);
  const ids = useMemo(
    () => activeLetters.map((letter) => `letter-${letter}`),
    [activeLetters],
  );
  const current = useLandedSection(ids);

  return (
    <nav className="glossary-azbar" aria-label="Alphabetical index">
      <div className="glossary-azbar-inner">
        {ALPHABET.map((letter) => {
          const hasTerms = present.has(letter);
          if (!hasTerms) {
            return (
              <a key={letter} aria-disabled="true" className="is-off">
                {letter}
              </a>
            );
          }
          const isActive = current === `letter-${letter}`;
          return (
            <a
              key={letter}
              href={`#letter-${letter}`}
              className={isActive ? "is-active" : undefined}
              aria-current={isActive ? "true" : undefined}
            >
              {letter}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
