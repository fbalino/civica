import { BrandMark } from "@/components/BrandMark";
import { EXPLORE_NAV_ITEMS } from "@/components/exploreNavItems";
import { IntentLink } from "@/components/IntentLink";
import { tier1Publishers } from "@/lib/content/site-state";
import { RIGHTS_REGISTRY_PATH } from "@/lib/claims/reuse-rights";

// Sources NOT covered by `tier1Publishers`: supporting feeds, governance
// specialists, and indices. Update by hand when a major new one lands.
// Shipped tier-1 publishers are appended below.
const NON_TIER1_FOOTER_SOURCES = [
  "CIA World Factbook (archived)",
  "Wikidata",
  "Wikimedia Commons",
  "V-Dem",
  "IPU Parline",
  "Constitute Project",
  "BR/CGV",
  "Freedom House",
  "Transparency CPI",
  "Global Peace Index",
  "Fragile States Index",
  "GDELT",
] as const;

type FooterLink = { label: string; href: string };

/**
 * Every part of the atlas, then what the header does not already offer. The
 * header's menus need scripts, so without them, and for a crawler that reads
 * only the first HTML, the first column is the way to those pages. The Record (`/blog`), API docs,
 * Design system, Status page, Licensing, Contact, and GitHub must survive any change here
 * (AGENTS.md, "Footer invariants").
 */
const FOOTER_COLUMNS: { title: string; links: readonly FooterLink[] }[] = [
  { title: "Explore", links: EXPLORE_NAV_ITEMS },
  {
    title: "Evidence",
    links: [
      { label: "Governance evidence", href: "/governance-evidence" },
      { label: "Governance change", href: "/governance-change" },
      { label: "Pulse changelog", href: "/civica-index/pulse-changelog" },
      { label: "Replication", href: "/civica-index/replication" },
      { label: "Corrections", href: "/civica-index/corrections" },
      { label: "Report a data issue", href: "/report-data-issue" },
    ],
  },
  {
    title: "Methodology",
    links: [
      { label: "All methods", href: "/methodology" },
      { label: "Our approach", href: "/methodology/approach" },
      { label: "Reconciliation", href: "/country/methodology/reconciliation" },
      { label: "Case studies", href: "/methodology/case-studies" },
      { label: "Policies", href: "/policies" },
    ],
  },
  {
    title: "Use Civica",
    links: [
      { label: "The Record", href: "/blog" },
      { label: "API docs", href: "/api-docs" },
      { label: "Design system", href: "/design-system" },
      { label: "Status page", href: "https://statuspage.incident.io/civica-atlas" },
      { label: "GitHub", href: "https://github.com/fbalino/civica" },
    ],
  },
  {
    title: "Civica Atlas",
    links: [
      { label: "About", href: "/about" },
      { label: "Advisory board", href: "/about/advisory-board" },
      { label: "Contact", href: "/contact" },
      { label: "Accessibility", href: "/accessibility" },
      { label: "Language", href: "/about#language" },
      { label: "Licensing", href: "/licensing" },
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
    ],
  },
];

export function SiteFooter() {
  const sources = [
    ...NON_TIER1_FOOTER_SOURCES,
    ...tier1Publishers.filter((publisher) => publisher.shipped).map((publisher) => publisher.shortName),
  ].join(", ");

  return (
    <footer id="site-footer" className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__about">
          <p className="site-footer__name">
            <BrandMark />
            Civica Atlas
          </p>
          <p>
            {/* PUBLIC_CLAIM: home.visible-positioning */}
            Civica Atlas is a provenance-first comparative reference to how
            every country is governed.
          </p>
          <p>
            Free to access. Reuse terms vary by source; see{" "}
            <IntentLink href={RIGHTS_REGISTRY_PATH}>Licensing</IntentLink>.
          </p>
          <p className="site-footer__sources">Sources include {sources}.</p>
        </div>

        <nav className="site-footer__nav" aria-label="Footer">
          {FOOTER_COLUMNS.map(({ title, links }) => (
            <div key={title}>
              <h2>{title}</h2>
              <ul>
                {links.map(({ label, href }) => (
                  <li key={href}>
                    {href.startsWith("/") ? (
                      <IntentLink href={href}>{label}</IntentLink>
                    ) : (
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {label}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
