"use client";

import { IntentLink } from "@/components/IntentLink";
import { usePathname } from "next/navigation";
import { EDITORIAL_NAV_ITEMS } from "@/components/editorialNavItems";
import { MORE_NAV_ITEMS, PRIMARY_NAV_ITEMS } from "@/components/exploreNavItems";
import { INDEX_NAV_ITEMS } from "@/components/indexNavItems";
import { METHODOLOGY_NAV_ITEMS } from "@/components/methodologyNavItems";
import { isNavItemActive } from "@/components/navActiveState";
import { useHeaderPanel } from "@/components/useHeaderPanel";

type Item = { href: string; label: string };

/** The phone menu: the header's links under the same names, in the same order. */
export function MobileNav() {
  const { open, toggle, buttonRef, panelRef } = useHeaderPanel({ covers: true });
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="menu-button"
        aria-expanded={open}
        aria-controls={open ? "site-menu" : undefined}
        onClick={toggle}
      >
        <svg viewBox="0 0 18 18" aria-hidden="true" focusable="false">
          <path d={open ? "M3.5 3.5l11 11M14.5 3.5l-11 11" : "M2 5.5h14M2 12.5h14"} />
        </svg>
        Menu
      </button>
      {open ? (
        <div ref={panelRef} id="site-menu" className="header-panel site-menu">
          <nav aria-label="Main">
            <MenuLinks items={PRIMARY_NAV_ITEMS} />
            <MenuSection title="Evidence" label="Governance Evidence pages" items={INDEX_NAV_ITEMS} />
            <MenuSection title="Methodology" label="Methodology pages" href="/methodology" items={METHODOLOGY_NAV_ITEMS} />
            <p className="site-menu__more">More</p>
            <MenuLinks items={MORE_NAV_ITEMS} />
            <MenuLinks items={EDITORIAL_NAV_ITEMS} />
          </nav>
        </div>
      ) : null}
    </>
  );
}

function MenuLinks({ items, label }: { items: readonly Item[]; label?: string }) {
  const pathname = usePathname();
  return (
    <ul aria-label={label}>
      {items.map(({ href, label }) => (
        <li key={href}>
          <IntentLink href={href} aria-current={isNavItemActive(pathname, href) ? "page" : undefined}>
            {label}
          </IntentLink>
        </li>
      ))}
    </ul>
  );
}

/** `label` is what the header calls the same panel. */
function MenuSection({ title, label, href, items }: { title: string; label: string; href?: string; items: readonly Item[] }) {
  return (
    <details>
      <summary>{title}</summary>
      <MenuLinks label={label} items={href ? [{ href, label: `All ${title.toLowerCase()}` }, ...items] : items} />
    </details>
  );
}
