export type IndexNavItem = {
  href: string;
  label: string;
};

/**
 * Flat list of governance-evidence and related research pages.
 *
 * Methodology pages are NOT listed here — they live under the
 * top-level /methodology nav link (the methodology hub at
 * `src/app/(reader)/methodology/page.tsx` indexes every methodology
 * document on the site, including the Civica Index methodology).
 *
 * If you're tempted to re-add methodology entries to this dropdown,
 * remember the duplication problem: the methodology hub is the single
 * source of truth for methodology navigation. The Index dropdown is
 * for non-methodology Index sub-pages only.
 */
export const INDEX_NAV_ITEMS: IndexNavItem[] = [
  { href: "/governance-evidence", label: "Governance evidence" },
  { href: "/governance-change", label: "Governance change" },
  { href: "/civica-index", label: "Research status" },
  { href: "/civica-index/pulse-changelog", label: "Pulse changelog" },
  { href: "/civica-index/replication", label: "Replication" },
  { href: "/civica-index/corrections", label: "Corrections" },
];
