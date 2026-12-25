"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * The three pages of a country. Each is its own address; the strip looks like
 * `<SectionNav>` but moves between pages, so it stays with the masthead.
 */
export function CountryTabBar({ slug }: { slug: string }) {
  const pathname = usePathname();
  const base = `/country/${slug}`;
  const tabs = [
    { href: base, label: "Factbook", active: pathname === base },
    { href: `${base}/civica-data`, label: "Civica Data", active: pathname.startsWith(`${base}/civica-data`) },
    { href: `${base}/constitution`, label: "Constitution", active: pathname.startsWith(`${base}/constitution`) },
  ];

  return (
    <nav aria-label="Country sections" className="section-nav section-nav--static">
      <ul className="section-nav__track">
        {tabs.map(({ href, label, active }) => (
          <li key={href}>
            <Link href={href} aria-current={active ? "page" : undefined}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
