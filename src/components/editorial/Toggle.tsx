import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/**
 * On or off, filled while on. For filters where several can be on, or where
 * the list is too long for a SegmentedControl. A link when the choice lives in
 * the address, a button when the page answers in place.
 */
export function Toggle({ on, children, className, ...target }: { on: boolean; children: ReactNode; className?: string } & (({ href: string } & Omit<ComponentProps<typeof Link>, "href">) | ({ href?: undefined } & ComponentProps<"button">))) {
  const classes = className ? `toggle ${className}` : "toggle";
  return target.href !== undefined ? (
    <Link className={classes} aria-current={on || undefined} {...target}>
      {children}
    </Link>
  ) : (
    <button type="button" className={classes} aria-pressed={on} {...target}>
      {children}
    </button>
  );
}
