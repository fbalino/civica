"use client";

import { IntentLink } from "@/components/IntentLink";
import { usePathname } from "next/navigation";
import { EDITORIAL_NAV_ITEMS } from "@/components/editorialNavItems";
import { MORE_NAV_ITEMS, PRIMARY_NAV_ITEMS } from "@/components/exploreNavItems";
import { INDEX_NAV_ITEMS } from "@/components/indexNavItems";
import { METHODOLOGY_NAV_ITEMS } from "@/components/methodologyNavItems";
import { NavDropdown } from "@/components/NavDropdown";
import { isNavItemActive, navSection } from "@/components/navActiveState";

type Item = { href: string; label: string };

/** The header's links on a wide screen. Narrower ones get `MobileNav`. */
export function NavLinks() {
  const pathname = usePathname();
  const section = navSection(pathname);
  const isActive = ({ href }: Item) => isNavItemActive(pathname, href);

  return (
    <nav className="site-nav" aria-label="Main">
      {PRIMARY_NAV_ITEMS.map((item) => (
        <IntentLink key={item.href} href={item.href} className="nav-link" aria-current={isActive(item) ? "page" : undefined}>
          {item.label}
        </IntentLink>
      ))}
      <NavDropdown label="Evidence" href="/governance-evidence" active={section === "evidence"} panelLabel="Governance Evidence pages">
        {(close) => <MenuItems items={INDEX_NAV_ITEMS} onNavigate={close} />}
      </NavDropdown>
      <NavDropdown label="Methodology" href="/methodology" active={section === "methodology"} panelLabel="Methodology pages">
        {(close) => <MenuItems items={METHODOLOGY_NAV_ITEMS} onNavigate={close} />}
      </NavDropdown>
      <NavDropdown
        label="More"
        active={section === null && [...MORE_NAV_ITEMS, ...EDITORIAL_NAV_ITEMS].some(isActive)}
        panelLabel="More pages"
      >
        {(close) => (
          <>
            <MenuItems items={MORE_NAV_ITEMS} onNavigate={close} />
            <MenuItems items={EDITORIAL_NAV_ITEMS} onNavigate={close} />
          </>
        )}
      </NavDropdown>
      {/* The menus need scripts. Without them this leads to the same pages, in the footer. */}
      <a href="#site-footer" className="nav-link nav-link--unscripted">More</a>
    </nav>
  );
}

function MenuItems({ items, onNavigate }: { items: readonly Item[]; onNavigate: () => void }) {
  return (
    <ul>
      {items.map(({ href, label }) => (
        <li key={href}>
          <IntentLink href={href} className="nav-dropdown-item" onClick={onNavigate}>
            {label}
          </IntentLink>
        </li>
      ))}
    </ul>
  );
}
