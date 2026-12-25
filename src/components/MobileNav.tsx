"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { IntentLink } from "@/components/IntentLink";
import { ArrowUpRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/ThemeToggle";
import { INDEX_NAV_ITEMS } from "@/components/indexNavItems";
import { METHODOLOGY_NAV_ITEMS } from "@/components/methodologyNavItems";
import {
  EXPLORE_NAV_GROUPS,
  type ExploreNavItem,
} from "@/components/exploreNavItems";
import { EDITORIAL_NAV_ITEMS } from "@/components/editorialNavItems";
import { ThemedDecorativeImage } from "@/components/ThemedDecorativeImage";
import { pageHeroArt } from "@/lib/data/page-hero-art";
import {
  isGovernanceEvidenceGroupActive,
  isMethodologyGroupActive,
} from "@/components/navActiveState";

const UTILITY_LINKS = [
  { href: "/about#sources", label: "Sources" },
  { href: "/api-docs", label: "API" },
  { href: "/contact", label: "Contact" },
  { href: "/licensing", label: "Licensing" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
];

function useIsActive(pathname: string) {
  return (href: string) => {
    const path = href.split("#")[0];
    if (!path) return false;
    return path === "/"
      ? pathname === "/"
      : pathname === path || pathname.startsWith(`${path}/`);
  };
}

/** Move focus to a page section without scrolling or leaving it focusable. */
function focusSection(section: HTMLElement) {
  if (!section.hasAttribute("tabindex")) {
    section.setAttribute("tabindex", "-1");
    section.addEventListener("blur", () => section.removeAttribute("tabindex"), {
      once: true,
    });
  }
  section.focus({ preventScroll: true });
}

export function MobileNav({
  searchSlot,
  logoSlot,
}: {
  searchSlot?: ReactNode;
  logoSlot?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  /** Where focus goes when the menu closes; the trigger unless a link says
   * otherwise. */
  const focusAfterClose = useRef<HTMLElement | null>(null);

  // A link to another page closes the menu when that page arrives; a link
  // within the current page changes no pathname, so close on the click.
  const closeForSamePageLink = (event: MouseEvent<HTMLElement>) => {
    const link = (event.target as Element).closest("a");
    if (
      !link ||
      link.target ||
      link.origin !== window.location.origin ||
      link.pathname !== window.location.pathname ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    focusAfterClose.current = link.hash
      ? document.getElementById(decodeURIComponent(link.hash.slice(1)))
      : null;
    setOpen(false);
  };

  useEffect(() => {
    const frame = requestAnimationFrame(() => setOpen(false));
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      const target = focusAfterClose.current;
      focusAfterClose.current = null;
      if (target) focusSection(target);
      else triggerRef.current?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="mobile-menu-trigger"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-expanded={open}
        aria-controls="civica-full-menu"
      >
        <span aria-hidden="true" className="mobile-menu-trigger__lines">
          <span />
          <span />
        </span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <MenuOverlay
            dialogRef={dialogRef}
            closeRef={closeRef}
            onClose={() => setOpen(false)}
            onLinkClick={closeForSamePageLink}
            pathname={pathname}
            searchSlot={searchSlot}
            logoSlot={logoSlot}
          />,
          document.body,
        )}
    </>
  );
}

function MenuOverlay({
  dialogRef,
  closeRef,
  onClose,
  onLinkClick,
  pathname,
  searchSlot,
  logoSlot,
}: {
  dialogRef: RefObject<HTMLDivElement | null>;
  closeRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onLinkClick: (event: MouseEvent<HTMLElement>) => void;
  pathname: string;
  searchSlot?: ReactNode;
  logoSlot?: ReactNode;
}) {
  const isActive = useIsActive(pathname);

  const homeArt = pageHeroArt("home");
  return (
    <div
      ref={dialogRef}
      id="civica-full-menu"
      className="mobile-menu"
      role="dialog"
      aria-modal="true"
      aria-label="Main menu"
      onClick={onLinkClick}
    >
      <div className="mobile-menu__art" aria-hidden="true">
        <ThemedDecorativeImage
          className="mobile-menu__art-image"
          src={homeArt.src}
          darkSrc={homeArt.darkSrc}
        />
      </div>
      <div className="mobile-menu__wash" aria-hidden="true" />

      <div className="mobile-menu__header">
        <IntentLink className="mobile-menu__brand" href="/">
          {logoSlot}
          <span>Civica Atlas</span>
        </IntentLink>
        <span className="mobile-menu__folio">Navigation · Reference atlas</span>
        <div className="mobile-menu__header-actions">
          <ThemeToggle />
          <button
            ref={closeRef}
            type="button"
            className="mobile-menu__close"
            onClick={onClose}
            aria-label="Close menu"
          >
            <span>Close</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
            >
              <path d="M4 4l12 12M16 4L4 16" />
            </svg>
          </button>
        </div>
      </div>

      <div className="mobile-menu__canvas">
        <section className="mobile-menu__explore" aria-labelledby="menu-explore-title">
          <div className="mobile-menu__intro mobile-menu__reveal">
            <span className="mobile-menu__eyebrow">Explore Civica</span>
            <h2 id="menu-explore-title">Every government. One atlas.</h2>
            <p>Countries, institutions, evidence, and the documents behind them.</p>
          </div>
          {searchSlot ? (
            <div className="mobile-menu__search mobile-menu__reveal">{searchSlot}</div>
          ) : null}
          <div className="mobile-menu__explore-groups mobile-menu__reveal">
            {EXPLORE_NAV_GROUPS.map((group) => (
              <div className="mobile-menu__explore-group" key={group.label}>
                <p className="mobile-menu__group-label">{group.label}</p>
                <nav aria-label={group.label}>
                  {group.items.map((item) => (
                    <ExploreLink
                      key={item.href}
                      item={item}
                      active={isActive(item.href)}
                    />
                  ))}
                </nav>
              </div>
            ))}
          </div>
        </section>

        <aside className="mobile-menu__reading-room">
          <MenuLinkGroup
            title="Governance Evidence"
            href="/governance-evidence"
            items={INDEX_NAV_ITEMS}
            isActive={isActive}
            groupActive={isGovernanceEvidenceGroupActive(pathname)}
          />
          <MenuLinkGroup
            title="Methodology"
            href="/methodology"
            items={METHODOLOGY_NAV_ITEMS}
            isActive={isActive}
            groupActive={isMethodologyGroupActive(pathname)}
          />
          <nav className="mobile-menu__editorial-links" aria-label="Editorial">
            {EDITORIAL_NAV_ITEMS.map((item) => (
              <IntentLink
                key={item.href}
                href={item.href}
                className={isActive(item.href) ? "is-active" : ""}
              >
                <span>{item.label}</span>
                <small>{item.descriptor}</small>
              </IntentLink>
            ))}
          </nav>
        </aside>
      </div>

      <div className="mobile-menu__footer">
        <a
          className="mobile-menu__status"
          href="https://statuspage.incident.io/civica-atlas"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span aria-hidden="true" />
          All systems operational
        </a>
        <nav className="mobile-menu__utility" aria-label="Reference and legal">
          {UTILITY_LINKS.map((item) => (
            <IntentLink key={item.href} href={item.href}>{item.label}</IntentLink>
          ))}
        </nav>
        <span className="mobile-menu__edition">Civica Atlas · 2026 edition</span>
      </div>
    </div>
  );
}

function ExploreLink({
  item,
  active,
}: {
  item: ExploreNavItem;
  active: boolean;
}) {
  return (
    <IntentLink
      href={item.href}
      className={`mobile-menu__explore-link${active ? " is-active" : ""}`}
    >
      <span className="mobile-menu__explore-copy">
        <strong>{item.label}</strong>
        <small>{item.description}</small>
      </span>
      <ArrowUpRight
        className="mobile-menu__arrow"
        aria-hidden="true"
        focusable="false"
      />
    </IntentLink>
  );
}

function MenuLinkGroup({
  title,
  href,
  items,
  isActive,
  groupActive,
}: {
  title: string;
  href: string;
  items: ReadonlyArray<{ href: string; label: string; descriptor: string }>;
  isActive: (href: string) => boolean;
  groupActive: boolean;
}) {
  return (
    <section className="mobile-menu__link-group mobile-menu__reveal">
      <IntentLink
        className={`mobile-menu__link-group-title${groupActive ? " is-active" : ""}`}
        href={href}
      >
        {title}<span aria-hidden="true">→</span>
      </IntentLink>
      <nav aria-label={title}>
        {items.map((item) => (
          <IntentLink
            key={item.href}
            href={item.href}
            className={isActive(item.href) ? "is-active" : ""}
          >
            <span>{item.label}</span>
            <small>{item.descriptor}</small>
          </IntentLink>
        ))}
      </nav>
    </section>
  );
}
