import type { ReactNode } from "react";
import { Chip } from "./Pill";

/*
 * BetaChip — the single canonical "Beta" pill for the whole site.
 *
 * It is the sand Chip (design-system §2: sans, mixed-case, tonal warning wash,
 * fully rounded).
 *
 * Use it for the Index Beta tag, methodology Beta tags, reconciliation version
 * tags, and advisory-board status. Content defaults to "Beta" but can be any
 * short status label (e.g. a version string).
 */

interface BetaChipProps {
  /** Chip content. Defaults to "Beta". */
  children?: ReactNode;
  /**
   * When true, applies the inline-with-a-heading spacing (left margin +
   * vertical-align) that the old `.editorial-beta-tag` carried next to an <h1>.
   */
  inHeading?: boolean;
  className?: string;
  "aria-label"?: string;
  title?: string;
}

export function BetaChip({
  children = "Beta",
  inHeading = false,
  className,
  "aria-label": ariaLabel,
  title,
}: BetaChipProps) {
  return (
    <Chip
      variant="neutral"
      size="sm"
      className={
        [inHeading ? "ui-chip--heading-inline" : null, className]
          .filter(Boolean)
          .join(" ") || undefined
      }
      aria-label={ariaLabel}
      title={title}
    >
      {children}
    </Chip>
  );
}
