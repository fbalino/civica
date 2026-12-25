/**
 * Everything a reader can browse to. The header shows the `primary` ones as
 * plain links and the rest under "More"; the phone menu lists them all. Both
 * read this array, so the two never disagree.
 */
export type ExploreNavItem = {
  href: string;
  label: string;
  /** Always visible in the header on a wide screen. */
  primary?: true;
};

export const EXPLORE_NAV_ITEMS: readonly ExploreNavItem[] = [
  { href: "/atlas", label: "Atlas", primary: true },
  { href: "/country", label: "Countries", primary: true },
  { href: "/compare", label: "Compare", primary: true },
  { href: "/elections", label: "Elections", primary: true },
  { href: "/constitution", label: "Constitutions" },
  { href: "/leaders", label: "Leaders" },
  { href: "/parties", label: "Parties" },
  { href: "/rankings", label: "Rankings" },
  { href: "/organizations", label: "Organizations" },
  { href: "/civica-conditions", label: "Conditions" },
  { href: "/glossary", label: "Glossary" },
];

export const PRIMARY_NAV_ITEMS = EXPLORE_NAV_ITEMS.filter((item) => item.primary);
export const MORE_NAV_ITEMS = EXPLORE_NAV_ITEMS.filter((item) => !item.primary);
