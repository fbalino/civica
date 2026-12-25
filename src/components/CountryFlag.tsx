"use client";

import type { CSSProperties } from "react";

function emojiFlag(iso2: string): string {
  return [...iso2.toUpperCase()]
    .map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
    .join("");
}

export function CountryFlag({
  iso2,
  size = 32,
  className,
  decorative = true,
}: {
  iso2: string | null;
  size?: number;
  className?: string;
  /**
   * Alt-text mode (DESIGN.md "Alternative text"). Defaults to `true`
   * (decorative: `alt="" aria-hidden`) because a visible country name sits
   * adjacent at essentially every current call site. Pass `decorative={false}`
   * for the rare standalone flag with no adjacent name (e.g. a bare legend
   * key) to get a descriptive `Flag of {ISO2}` alt. The default keeps flags on
   * Index-change-control-protected surfaces (e.g. RankingsMatrix) accessible
   * without editing those files.
   */
  decorative?: boolean;
}) {
  const classes = className ? `country-flag ${className}` : "country-flag";
  const flagSize = { "--flag-size": `${size}px` } as CSSProperties;

  if (!iso2)
    return (
      <span
        className={classes}
        style={flagSize}
        aria-hidden={decorative ? true : undefined}
      />
    );

  const code = iso2.toLowerCase();
  const alt = decorative ? "" : `Flag of ${iso2.toUpperCase()}`;

  return (
    <span
      className={classes}
      style={flagSize}
      aria-hidden={decorative ? true : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`https://flagcdn.com/${code}.svg`}
        alt={alt}
        aria-hidden={decorative ? true : undefined}
        width={size}
        // Reserve a flag-shaped box (~5:3) BEFORE load. Critical with
        // loading="lazy": an `height:auto` image is 0px tall pre-load, so the
        // lazy observer never sees it enter the viewport and never loads it.
        // The attr seeds the box; CSS `height:auto` corrects to the flag's true
        // aspect once the SVG's intrinsic 2:1 / 3:2 / 1:1 ratio is known.
        height={Math.round(size * 0.6)}
        loading="lazy"
        onError={(e) => {
          const target = e.currentTarget;
          const parent = target.parentElement;
          if (parent) {
            parent.textContent = emojiFlag(iso2);
          }
        }}
      />
    </span>
  );
}
