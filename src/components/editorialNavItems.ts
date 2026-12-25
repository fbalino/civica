export type EditorialNavItem = {
  href: string;
  label: string;
};

/** What Civica publishes about itself, last in the header's "More" and in the phone menu. */
export const EDITORIAL_NAV_ITEMS: EditorialNavItem[] = [
  { href: "/blog", label: "The Record" },
  { href: "/about", label: "About" },
];
