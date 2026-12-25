import { createHash } from "node:crypto";

/**
 * APR-D179 — decide which cached pages `operations.refresh-pages` rebuilds.
 *
 * Every night the job fingerprints the database content each page group
 * renders and compares it with the fingerprint stored when that group was
 * last rebuilt successfully. Only changed groups are regenerated, so an
 * unchanged page is never rewritten into the page cache.
 *
 * Page groups:
 * - two per country: its profile (`/country/<slug>`, `/civica-data`,
 *   `/constitution`, and its Governance Evidence page), and its Constitution
 *   Explorer page, which is 1-2 MB and renders only constitution rows, so a
 *   new bill must not rewrite it. Together about 1,140 of the roughly 1,220
 *   cached URLs;
 * - one `site` group: every other cached page (home, rankings, leaders,
 *   organizations, methodology, the sitemap, and so on). It is rebuilt every
 *   night without a fingerprint: those pages read many tables across the
 *   site, and an incomplete dependency list would leave one stale for up to
 *   the 30-day backstop.
 *
 * Each group's digest combines the inputs every country shares (for profiles
 * the country list, source metadata, and release pointers; for the Explorer
 * the list of indexed constitutions) with that country's own rows, so a
 * shared change rebuilds that kind of page for every country.
 */

/** Names the dependency map. Changing it rebuilds every page once. */
export const PAGE_FINGERPRINT_VERSION = "page-fingerprint/v2";

export const SITE_PAGE_KEY = "site";

const COUNTRY_PAGE_KEY_PREFIX = "country:";

/**
 * Keyed by slug, not jurisdiction id, so a slug that disappears (renamed,
 * hidden, or removed) is detectable and its old URLs can be invalidated.
 */
export function countryPageKey(slug: string): string {
  return `${COUNTRY_PAGE_KEY_PREFIX}${slug}`;
}

/** Digest of the rows one country's page groups render. */
export interface CountryFingerprint {
  jurisdictionId: string;
  slug: string;
  profile: string;
  constitution: string;
}

export interface CurrentFingerprints {
  /** Inputs every country's pages of that kind read. */
  shared: { profile: string; constitution: string };
  countries: readonly CountryFingerprint[];
}

/** One stored row covers both of a country's page groups (`storedDigests`). */
export interface StoredFingerprint {
  fingerprint: string;
  fingerprintVersion: string;
}

export type PageRebuildForce =
  | { kind: "none" }
  | { kind: "all" }
  | { kind: "countries"; slugs: readonly string[] };

export interface PageRebuildEntry {
  pageKey: string;
  fingerprint: string;
}

const COUNTRY_GROUPS = ["profile", "constitution"] as const;
export type CountryGroup = (typeof COUNTRY_GROUPS)[number];

export interface CountryRebuild {
  slug: string;
  group: CountryGroup;
  reason: "new" | "changed" | "forced";
  paths: string[];
}

export interface PageRebuildPlan {
  /** In the order to rebuild: every profile, then every Explorer page. */
  groups: CountryRebuild[];
  /** What to store for each country, given the groups that were rebuilt. */
  digests: ReadonlyMap<
    string,
    { current: Record<CountryGroup, string>; stored: Record<CountryGroup, string> }
  >;
  /**
   * The non-country pages, rebuilt on every scheduled run and `force=all`.
   * Null only for a run forced for named countries.
   */
  site: { pageKey: string; reason: "nightly" | "forced" } | null;
  /** Forced slugs that match no country. */
  unknownSlugs: string[];
  /**
   * Slugs rebuilt in an earlier run that no current country has. Their old
   * URLs are invalidated and their stored fingerprints forgotten.
   */
  retiredSlugs: string[];
}

/** Half of a stored SHA-256-sized value. */
const DIGEST_LENGTH = 32;
const NEVER_REBUILT = "0".repeat(DIGEST_LENGTH);

function digest(shared: string, own: string): string {
  return createHash("sha256")
    .update(`${PAGE_FINGERPRINT_VERSION}\n${shared}\n${own}\n`)
    .digest("hex")
    .slice(0, DIGEST_LENGTH);
}

/**
 * The table's CHECK allows one 64-character hexadecimal value per country, so
 * a row holds the two group digests side by side: profile, then constitution.
 */
function storedDigests(
  stored: StoredFingerprint | undefined,
): Record<CountryGroup, string> {
  if (stored?.fingerprintVersion !== PAGE_FINGERPRINT_VERSION) {
    return { profile: NEVER_REBUILT, constitution: NEVER_REBUILT };
  }
  return {
    profile: stored.fingerprint.slice(0, DIGEST_LENGTH),
    constitution: stored.fingerprint.slice(DIGEST_LENGTH),
  };
}

/** One country's page addresses in a group; not every country has them all. */
export function countryPagePaths(slug: string, group: CountryGroup): string[] {
  return group === "constitution"
    ? [`/constitution/${slug}`]
    : [
        `/country/${slug}`,
        `/country/${slug}/civica-data`,
        `/country/${slug}/constitution`,
        `/governance-evidence/${slug}`,
      ];
}

/** Every address a country's pages can have, whether or not published. */
export function allCountryPagePaths(slug: string): string[] {
  return COUNTRY_GROUPS.flatMap((group) => countryPagePaths(slug, group));
}

/**
 * Compare the current fingerprints with the stored ones. Unchanged groups
 * are left alone. A forced rebuild ignores the stored values and covers
 * exactly the countries it names; other changed ones wait for the next night.
 * `published` holds the addresses the sitemap lists: a page outside it is
 * not requested, except an Explorer page rebuilt before its constitution was
 * removed, which must now say that none is on file.
 */
export function planPageRebuild(
  current: CurrentFingerprints,
  stored: ReadonlyMap<string, StoredFingerprint>,
  published: ReadonlySet<string>,
  force: PageRebuildForce = { kind: "none" },
): PageRebuildPlan {
  const forcedSlugs = new Set(force.kind === "countries" ? force.slugs : []);
  const knownSlugs = new Set(current.countries.map((row) => row.slug));
  const countries = [...current.countries].sort((left, right) =>
    left.slug.localeCompare(right.slug),
  );
  const digests = new Map(
    countries.map((row) => [
      row.slug,
      {
        current: {
          profile: digest(current.shared.profile, row.profile),
          constitution: digest(current.shared.constitution, row.constitution),
        },
        stored: storedDigests(stored.get(countryPageKey(row.slug))),
      },
    ]),
  );

  const groups = COUNTRY_GROUPS.flatMap((group) =>
    countries.flatMap(({ slug }): CountryRebuild[] => {
      const { current: now, stored: before } = digests.get(slug)!;
      const rebuiltBefore = before[group] !== NEVER_REBUILT;
      const paths = countryPagePaths(slug, group).filter(
        (path) =>
          published.has(path) || (group === "constitution" && rebuiltBefore),
      );
      const forced = force.kind === "all" || forcedSlugs.has(slug);
      const due = force.kind === "none" && before[group] !== now[group];
      if (paths.length === 0 || !(forced || due)) return [];
      const reason = forced ? "forced" : rebuiltBefore ? "changed" : "new";
      return [{ slug, group, reason, paths }];
    }),
  );

  return {
    groups,
    digests,
    site:
      force.kind === "countries"
        ? null
        : {
            pageKey: SITE_PAGE_KEY,
            reason: force.kind === "all" ? "forced" : "nightly",
          },
    unknownSlugs: [...forcedSlugs].filter((slug) => !knownSlugs.has(slug)).sort(),
    retiredSlugs: [...stored.keys()]
      .filter((key) => key.startsWith(COUNTRY_PAGE_KEY_PREFIX))
      .map((key) => key.slice(COUNTRY_PAGE_KEY_PREFIX.length))
      .filter((slug) => !knownSlugs.has(slug))
      .sort(),
  };
}

/** True for a path that belongs to a country page group. */
export function isCountryPagePath(path: string): boolean {
  return (
    (/^\/country\/[^/]+(?:\/civica-data|\/constitution)?$/.test(path) &&
      !path.startsWith("/country/methodology")) ||
    /^\/governance-evidence\/[^/]+$/.test(path) ||
    (/^\/constitution\/[^/]+$/.test(path) &&
      path !== "/constitution/search" &&
      path !== "/constitution/open")
  );
}

/**
 * Country rows to store after a run. A group's new digest is stored only when
 * every one of its pages was regenerated; otherwise its previous digest stays,
 * so the group is retried on the next run. The site group has no fingerprint.
 */
export function fingerprintsToStore(
  plan: PageRebuildPlan,
  unrefreshedPaths: ReadonlySet<string>,
): PageRebuildEntry[] {
  const rebuilt = plan.groups.filter(({ paths }) =>
    paths.every((path) => !unrefreshedPaths.has(path)),
  );
  return [...Map.groupBy(rebuilt, ({ slug }) => slug)].map(([slug, done]) => {
    const { current, stored } = plan.digests.get(slug)!;
    const groups = new Set(done.map(({ group }) => group));
    return {
      pageKey: countryPageKey(slug),
      fingerprint: COUNTRY_GROUPS.map((group) =>
        groups.has(group) ? current[group] : stored[group],
      ).join(""),
    };
  });
}
