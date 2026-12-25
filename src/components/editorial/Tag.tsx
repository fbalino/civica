import type { ComponentProps } from "react";

/** The state of a system, a review, or a form. Never of a country. */
export type TagTone = "none" | "success" | "warning" | "danger";

/**
 * One or two words that name what something is: a version, a kind, a state.
 * It is never pressed. A name stands in a thin frame; a state has a small mark
 * before it instead, so no words ever lie on a colour.
 */
export function Tag({ tone = "none", className, ...props }: { tone?: TagTone } & ComponentProps<"span">) {
  const classes = ["tag", tone !== "none" && `tag--${tone}`, className].filter(Boolean).join(" ");
  return <span className={classes} {...props} />;
}
