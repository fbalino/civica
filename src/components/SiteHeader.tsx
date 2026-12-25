import { IntentLink } from "@/components/IntentLink";
import { type ReactNode } from "react";
import { NavLinks } from "@/components/NavLinks";
import { ThemeToggle } from "@/components/ThemeToggle";
import { MobileNav } from "@/components/MobileNav";
import { Button } from "@/components/editorial/Button";

export function SiteHeader({
  searchSlot,
  logoSlot,
  logoSlotSmall,
}: {
  searchSlot?: ReactNode;
  logoSlot?: ReactNode;
  logoSlotSmall?: ReactNode;
}) {
  return (
    <nav
      id="site-header"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 var(--spacing-page-x)",
        height: 56,
        borderBottom: "1px solid var(--color-border-default)",
        position: "sticky",
        top: 0,
        zIndex: "var(--z-sticky)",
        background: "var(--color-surface-nav)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
      }}
    >
      {/* Left: Logo */}
      <IntentLink
        href="/"
        style={{
          cursor: "pointer",
          textDecoration: "none",
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexShrink: 0,
        }}
      >
        {logoSlot}
        <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span
            style={{
              fontFamily: "var(--font-heading)",
              fontSize: "var(--text-24)",
              fontWeight: 300,
              letterSpacing: "var(--tracking-tighter)",
              color: "var(--color-text-primary)",
              lineHeight: 1,
              whiteSpace: "nowrap",
            }}
          >
            Civica Atlas
          </span>
        </span>
      </IntentLink>

      {/* Center: Atlas controls or NavLinks */}
      <div
        className="site-header__nav"
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          minWidth: 0,
          padding: "0 16px",
        }}
      >
        <NavLinks />
      </div>

      {/* Right: Theme toggle + Explore CTA (desktop) + hamburger (mobile) */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
        <ThemeToggle />
        {/* Primary CTA — desktop only; mobile users get the hamburger menu instead.
            */}
        <Button variant="primary" arrow href="/country" className="site-header__cta">
          Explore Countries
        </Button>
        <MobileNav searchSlot={searchSlot} logoSlot={logoSlotSmall} />
      </div>
    </nav>
  );
}
