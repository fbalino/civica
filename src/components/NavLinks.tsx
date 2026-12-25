"use client";

import { IntentLink } from "@/components/IntentLink";
import { usePathname } from "next/navigation";
import { INDEX_NAV_ITEMS } from "@/components/indexNavItems";
import { METHODOLOGY_NAV_ITEMS } from "@/components/methodologyNavItems";
import { EXPLORE_NAV_GROUPS } from "@/components/exploreNavItems";
import { ExploreMenuPanel } from "@/components/ExploreMenuPanel";
import { EDITORIAL_NAV_ITEMS } from "@/components/editorialNavItems";
import { NavDropdown } from "@/components/NavDropdown";
import {
  isExploreGroupActive,
  isGovernanceEvidenceGroupActive,
  isMethodologyGroupActive,
} from "@/components/navActiveState";

/** All hrefs that live under the "Explore" dropdown — used to light the
 * trigger active when the reader is on any of the eight browse surfaces. */
const EXPLORE_HREFS = EXPLORE_NAV_GROUPS.flatMap((g) =>
  g.items.map((i) => i.href),
);

export function NavLinks() {
  const pathname = usePathname();

  const isActiveHref = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(href + "/");

  const indexActive = isGovernanceEvidenceGroupActive(pathname);

  const methodologyActive = isMethodologyGroupActive(pathname);

  // Exclude the Methodology surfaces: they physically live under
  // `/country/methodology`, whose `/country` prefix would otherwise light
  // BOTH the Explore trigger and the Methodology trigger on the same page.
  // Methodology wins that overlap — the reader is reading methodology, not
  // browsing a country.
  const exploreActive = isExploreGroupActive(pathname, EXPLORE_HREFS);

  return (
    <nav
      aria-label="Main"
      style={{ display: "flex", alignItems: "center", gap: 2 }}
    >
      <NavDropdown
        label="Explore"
        active={exploreActive}
        panelId="explore-navigation-panel"
        panelLabel="Explore Civica Atlas"
        panelClassName="explore-menu"
      >
        {(close) => (
          <ExploreMenuPanel
            groups={EXPLORE_NAV_GROUPS}
            isActiveHref={isActiveHref}
            onNavigate={close}
          />
        )}
      </NavDropdown>

      <NavDropdown
        label="Governance Evidence"
        href="/governance-evidence"
        active={indexActive}
        panelLabel="Governance evidence and research sections"
      >
        {(close) => <SectionLinks items={INDEX_NAV_ITEMS} onNavigate={close} />}
      </NavDropdown>

      <NavDropdown
        label="Methodology"
        href="/methodology"
        active={methodologyActive}
        panelLabel="Methodology sections"
      >
        {(close) => (
          <SectionLinks items={METHODOLOGY_NAV_ITEMS} onNavigate={close} />
        )}
      </NavDropdown>

      {EDITORIAL_NAV_ITEMS.map(({ href, label }) => (
        <IntentLink
          key={href}
          href={href}
          className={`tab-nav ${isActiveHref(href) ? "tab-nav--active" : ""}`}
          style={{ textDecoration: "none" }}
        >
          {label}
        </IntentLink>
      ))}
    </nav>
  );
}

function SectionLinks({
  items,
  onNavigate,
}: {
  items: ReadonlyArray<{ href: string; label: string }>;
  onNavigate: () => void;
}) {
  return items.map((item) => (
    <IntentLink
      key={item.href}
      href={item.href}
      className="nav-dropdown-item"
      onClick={onNavigate}
    >
      {item.label}
    </IntentLink>
  ));
}
