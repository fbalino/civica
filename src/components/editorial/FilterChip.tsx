import type { ReactNode } from "react";
import Link from "next/link";

type FilterChipProps = {
  active: boolean;
  children: ReactNode;
} & ({ href: string } | { onClick: () => void });

/**
 * One choice in a row of filters. A link when the filter lives in the URL, a
 * toggle button when the page filters in place.
 */
export function FilterChip({ active, children, ...target }: FilterChipProps) {
  const className = active ? "editorial-chip editorial-chip--active" : "editorial-chip";
  return "href" in target ? (
    <Link href={target.href} className={className} aria-current={active ? "true" : undefined}>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={target.onClick} className={className} aria-pressed={active}>
      {children}
    </button>
  );
}
