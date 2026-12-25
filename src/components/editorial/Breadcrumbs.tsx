import Link from "next/link";

export interface Crumb {
  label: string;
  /** Omit for the current page, which is always the last crumb. */
  href?: string;
}

/**
 * The one breadcrumb trail. It always starts at Home, so callers list only
 * what comes after it, and matches the BreadcrumbList structured data.
 */
export function Breadcrumbs({ items }: { items: readonly Crumb[] }) {
  return (
    <nav className="editorial-breadcrumbs" aria-label="Breadcrumb">
      <ol className="editorial-breadcrumbs-list">
        {[{ label: "Home", href: "/" }, ...items].map(({ label, href }) => (
          <li className="editorial-breadcrumbs-item" key={label}>
            {href ? <Link href={href}>{label}</Link> : <span aria-current="page">{label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
