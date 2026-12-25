import type { ReactNode } from "react";

/*
 * Chip: a short name in a thin frame, in sentence case. The tones sage, sand,
 * and rose add a small mark of the state's colour before the words; the others
 * only name. All styling is in `.ui-chip*` (src/app/styles/primitives.css),
 * never in inline style objects.
 */

/** The tones a caller may name. */
export type ChipTone = "neutral" | "sage" | "sand" | "rose" | "blue" | "accent";

/**
 * Legacy Pill variants kept as a thin alias so existing
 * `<Pill variant="success" />` call-sites keep working. Mapped onto the
 * tonal set below.
 */
type LegacyVariant = "default" | "accent" | "success" | "warn" | "danger" | "info";

export type ChipVariant = ChipTone | LegacyVariant;
type ChipSize = "sm" | "md";

/** Normalise legacy variant names to canonical tones. */
const VARIANT_TONE: Record<ChipVariant, ChipTone> = {
  // canonical tones map to themselves
  neutral: "neutral",
  sage: "sage",
  sand: "sand",
  rose: "rose",
  blue: "blue",
  accent: "accent",
  // legacy aliases
  default: "neutral",
  success: "sage",
  warn: "sand",
  danger: "rose",
  info: "blue",
};

interface ChipProps {
  children: ReactNode;
  variant?: ChipVariant;
  size?: ChipSize;
  /** Extra class names (layout modifiers such as `ui-chip--heading-inline`). */
  className?: string;
  /** Accessible label, forwarded to the rendered element. */
  "aria-label"?: string;
  /** Native tooltip, forwarded to the rendered element. */
  title?: string;
}

/**
 * Class names are the whole styling contract: `.ui-chip` plus a tone modifier
 * and, for the medium size, `.ui-chip--md` (all in primitives.css). No inline
 * style is emitted, so repeated chips cost a short class string instead of a
 * style object in every page's HTML and React payload.
 */
export function Chip({
  children,
  variant = "neutral",
  size = "sm",
  className,
  "aria-label": ariaLabel,
  title,
}: ChipProps) {
  const tone = VARIANT_TONE[variant];
  const classes = ["ui-chip", `ui-chip--${tone}`];
  if (size === "md") classes.push("ui-chip--md");
  if (className) classes.push(className);
  return (
    <span className={classes.join(" ")} aria-label={ariaLabel} title={title}>
      {children}
    </span>
  );
}

/**
 * `Pill` — backwards-compatible alias. Existing imports
 * (`import { Pill } from "@/components/editorial/Pill"`) and the legacy variant
 * names keep working; the rendered look is now the new mixed-case sans Chip.
 */
export const Pill = Chip;
