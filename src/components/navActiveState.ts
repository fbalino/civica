/**
 * Which header section the reader is in. A path belongs to one section only,
 * so the header never marks two.
 */
export type NavSection = "methodology" | "evidence" | null;

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** Methodology pages also live inside /civica-index and /country. */
export function navSection(pathname: string): NavSection {
  const methodology = ["/methodology", "/civica-index/methodology", "/country/methodology", "/civica-conditions/methodology"];
  if (methodology.some((base) => under(pathname, base))) return "methodology";
  const evidence = ["/governance-evidence", "/governance-change", "/civica-index"];
  if (evidence.some((base) => under(pathname, base))) return "evidence";
  return null;
}

/** Whether a header link leads to the page being read, or to one above it. */
export function isNavItemActive(pathname: string, href: string): boolean {
  const path = href.split("#")[0];
  if (!path) return false;
  if (path === "/") return pathname === "/";
  return under(pathname, path) && (navSection(pathname) === null || navSection(path) !== null);
}
