export type MethodologyNavItem = {
  href: string;
  label: string;
};

/**
 * Flat list of methodology pages shown in the "Methodology" dropdown
 * in the top nav (and the mobile nav drawer).
 *
 * The /methodology hub is the single source of truth for methodology
 * navigation — this list mirrors the entries the hub renders, with
 * one short label per page for the compact dropdown surface.
 *
 * If you add a new methodology page, add an entry here AND a card on
 * the /methodology hub at `src/app/(reader)/methodology/page.tsx`.
 * Keep them in sync.
 */
export const METHODOLOGY_NAV_ITEMS: MethodologyNavItem[] = [
  { href: "/methodology/approach", label: "Approach" },
  { href: "/country/methodology/reconciliation", label: "Reconciliation" },
  { href: "/methodology/case-studies", label: "Case studies" },
  { href: "/methodology/provenance-coverage", label: "Provenance coverage" },
  { href: "/methodology/source-coverage", label: "Source coverage" },
  { href: "/civica-index/methodology", label: "Civica Index" },
  { href: "/civica-index/methodology/pca-appendix", label: "PCA appendix" },
  { href: "/civica-index/methodology/pulse", label: "Pulse" },
  { href: "/civica-index/methodology/pulse/backtest", label: "Pulse backtest" },
  { href: "/civica-index/methodology/peer-grouping", label: "Peer grouping" },
];
