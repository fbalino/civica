import type { MetadataRoute } from "next";
import { conditionsReleasePath } from "@/lib/conditions/public-release";
import { constitutionReaderPath } from "@/lib/constitution/slugs";
import { getConditionsReleaseHeaders } from "@/lib/db/queries-conditions";
import { getIndexedConstitutionCountries } from "@/lib/db/queries-constitution-index";
import { getReferenceJurisdictionList } from "@/lib/db/queries-jurisdictions";
import {
  GOVERNANCE_CHANGE_SERIES,
  governanceChangePath,
} from "@/lib/governance-change/series";
import { getAllPosts } from "@/lib/blog";
import { ORGANIZATIONS } from "@/lib/data/international-organizations";
import { absoluteUrl, METADATA_CONTENT_RELEASE_DATE } from "@/lib/site";
import { escapeSitemapUrl } from "@/lib/seo/sitemap-xml";

// Cached; the nightly operations.refresh-pages job rebuilds it after the
// day's imports (PLT-033).
export const revalidate = 2592000;

type ChangeFrequency = "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";

interface StaticRoute {
  path: string;
  changeFrequency: ChangeFrequency;
  priority: number;
}

// High-value country comparisons for sitemap coverage. Canonical URLs use
// query params; legacy /compare/<a>-vs-<b> URLs 308-redirect to these.
const PRIORITY_COMPARISONS: Array<[string, string]> = [
  ["united-states", "united-kingdom"],
  ["united-states", "china"],
  ["china", "india"],
  ["france", "germany"],
  ["united-states", "russia"],
  ["japan", "south-korea"],
  ["united-kingdom", "canada"],
  ["brazil", "argentina"],
  ["australia", "new-zealand"],
  ["india", "pakistan"],
];

const PUBLIC_STATIC_ROUTES: StaticRoute[] = [
  { path: "/", changeFrequency: "weekly", priority: 1.0 },
  { path: "/atlas", changeFrequency: "weekly", priority: 0.95 },
  { path: "/country", changeFrequency: "weekly", priority: 0.9 },
  { path: "/leaders", changeFrequency: "daily", priority: 0.7 },
  { path: "/parties", changeFrequency: "weekly", priority: 0.8 },
  { path: "/compare", changeFrequency: "monthly", priority: 0.6 },
  { path: "/civica-index", changeFrequency: "monthly", priority: 0.5 },
  { path: "/civica-index/methodology", changeFrequency: "monthly", priority: 0.7 },
  { path: "/civica-index/methodology/pca-appendix", changeFrequency: "monthly", priority: 0.5 },
  { path: "/civica-index/methodology/peer-grouping", changeFrequency: "monthly", priority: 0.6 },
  { path: "/civica-index/methodology/pulse", changeFrequency: "monthly", priority: 0.6 },
  { path: "/civica-index/methodology/pulse/backtest", changeFrequency: "monthly", priority: 0.5 },
  { path: "/civica-index/pulse-changelog", changeFrequency: "monthly", priority: 0.7 },
  { path: "/civica-index/corrections", changeFrequency: "monthly", priority: 0.4 },
  { path: "/report-data-issue", changeFrequency: "monthly", priority: 0.5 },
  { path: "/civica-index/replication", changeFrequency: "monthly", priority: 0.5 },
  { path: "/methodology", changeFrequency: "monthly", priority: 0.7 },
  { path: "/policies", changeFrequency: "monthly", priority: 0.5 },
  { path: "/methodology/approach", changeFrequency: "monthly", priority: 0.6 },
  { path: "/methodology/case-studies", changeFrequency: "monthly", priority: 0.6 },
  { path: "/methodology/provenance-coverage", changeFrequency: "weekly", priority: 0.6 },
  { path: "/methodology/source-coverage", changeFrequency: "weekly", priority: 0.6 },
  { path: "/country/methodology/reconciliation", changeFrequency: "monthly", priority: 0.6 },
  { path: "/country/methodology/reconciliation/disputes", changeFrequency: "weekly", priority: 0.5 },
  { path: "/api-docs", changeFrequency: "monthly", priority: 0.6 },
  { path: "/design-system", changeFrequency: "monthly", priority: 0.5 },
  { path: "/elections", changeFrequency: "weekly", priority: 0.7 },
  { path: "/elections/systems", changeFrequency: "monthly", priority: 0.6 },
  { path: "/organizations", changeFrequency: "monthly", priority: 0.6 },
  { path: "/civica-conditions", changeFrequency: "weekly", priority: 0.7 },
  { path: "/governance-evidence", changeFrequency: "weekly", priority: 0.95 },
  { path: "/governance-change", changeFrequency: "weekly", priority: 0.7 },
  ...GOVERNANCE_CHANGE_SERIES.slice(1).map((series) => ({
    path: governanceChangePath(series),
    changeFrequency: "weekly" as const,
    priority: 0.5,
  })),
  { path: "/rankings", changeFrequency: "weekly", priority: 0.7 },
  { path: "/blog", changeFrequency: "weekly", priority: 0.7 },
  { path: "/about", changeFrequency: "monthly", priority: 0.4 },
  { path: "/about/advisory-board", changeFrequency: "monthly", priority: 0.4 },
  { path: "/about/advisory-board/apply", changeFrequency: "monthly", priority: 0.3 },
  { path: "/constitution", changeFrequency: "weekly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.4 },
  { path: "/licensing", changeFrequency: "monthly", priority: 0.4 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/glossary", changeFrequency: "monthly", priority: 0.5 },
];

// Checked-in fallback for every route with no real per-row timestamp
// (static routes, organization pages, and comparison legs missing both
// `updatedAt`/`createdAt`). Never derive this from the request-time clock —
// `scripts/validate-metadata.ts` rejects argument-less `new Date()` here.
const FALLBACK_LAST_MODIFIED = new Date(METADATA_CONTENT_RELEASE_DATE);

type JurisdictionRow = Awaited<ReturnType<typeof getReferenceJurisdictionList>>[number];

/** Most-recent stored timestamp for a jurisdiction row, falling back to the
 *  checked-in content-release date when neither column is populated. */
function jurisdictionLastModified(row: Pick<JurisdictionRow, "updatedAt" | "createdAt">): Date {
  return row.updatedAt ?? row.createdAt ?? FALLBACK_LAST_MODIFIED;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let countries: JurisdictionRow[] = [];
  let indexedConstitutions = new Set<string>();
  let conditionsReleases: Awaited<
    ReturnType<typeof getConditionsReleaseHeaders>
  > = [];
  if (process.env.DATABASE_URL) {
    // A configured database that fails throws, so the page cache keeps the
    // last good sitemap instead of caching one without country pages
    // (PLT-033). The nightly page rebuild also reads this list.
    const [jurisdictions, constitutions, releases] = await Promise.all([
      getReferenceJurisdictionList(),
      getIndexedConstitutionCountries({ throwOnError: true }),
      getConditionsReleaseHeaders(),
    ]);
    countries = jurisdictions;
    indexedConstitutions = new Set(constitutions.map((row) => row.slug));
    conditionsReleases = releases;
  }
  // Without DATABASE_URL (the credential-free CI build) the sitemap lists
  // only the static, organization, comparison, and blog routes.

  const staticPages: MetadataRoute.Sitemap = PUBLIC_STATIC_ROUTES.map(
    ({ path, changeFrequency, priority }) => ({
      url: absoluteUrl(path),
      lastModified: FALLBACK_LAST_MODIFIED,
      changeFrequency,
      priority,
    })
  );

  // /country/[slug] is the single canonical per-country reader (Factbook ·
  // Among all states · Constitution tabs). The legacy /factbook/[slug],
  // /countries/[slug], and legacy /civica-index/[slug] surfaces redirect here.
  // Each tab is a distinct indexable URL, so all three emit one entry per
  // country, sharing the same stored jurisdiction timestamp.
  const countryPages: MetadataRoute.Sitemap = countries.flatMap((country) => {
    const lastModified = jurisdictionLastModified(country);
    return [
      {
        url: absoluteUrl(`/country/${country.slug}`),
        lastModified,
        changeFrequency: "weekly" as const,
        priority: 0.9,
      },
      {
        url: absoluteUrl(`/country/${country.slug}/civica-data`),
        lastModified,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      },
      {
        url: absoluteUrl(`/country/${country.slug}/constitution`),
        lastModified,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      },
      ...(country.status.type === "sovereign_state"
        ? [
            {
              url: absoluteUrl(`/governance-evidence/${country.slug}`),
              lastModified,
              changeFrequency: "monthly" as const,
              priority: 0.5,
            },
          ]
        : []),
      ...(indexedConstitutions.has(country.slug)
        ? [
            {
              url: absoluteUrl(constitutionReaderPath([country.slug])),
              lastModified,
              changeFrequency: "monthly" as const,
              priority: 0.4,
            },
          ]
        : []),
    ];
  });

  // Releases are immutable, so each one's own creation date is its last change.
  const conditionsPages: MetadataRoute.Sitemap = conditionsReleases.map(
    (release) => ({
      url: absoluteUrl(conditionsReleasePath(release.releaseId)),
      lastModified: new Date(release.createdAt),
      changeFrequency: "yearly" as const,
      priority: 0.4,
    }),
  );

  const organizationPages: MetadataRoute.Sitemap = ORGANIZATIONS.map((org) => ({
    url: absoluteUrl(`/organizations/${org.slug}`),
    lastModified: FALLBACK_LAST_MODIFIED,
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));

  const posts = getAllPosts();
  const blogPages: MetadataRoute.Sitemap = posts.map((post) => ({
    url: absoluteUrl(`/blog/${post.slug}`),
    lastModified: new Date(post.date),
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  const lastModifiedBySlug = new Map(
    countries.map((country) => [country.slug, jurisdictionLastModified(country)])
  );

  const comparisonPages: MetadataRoute.Sitemap = PRIORITY_COMPARISONS.map(([a, b]) => {
    const dateA = lastModifiedBySlug.get(a);
    const dateB = lastModifiedBySlug.get(b);
    const lastModified =
      dateA && dateB
        ? new Date(Math.max(dateA.getTime(), dateB.getTime()))
        : (dateA ?? dateB ?? FALLBACK_LAST_MODIFIED);
    return {
      url: absoluteUrl(`/compare?c=${encodeURIComponent(a)}&c=${encodeURIComponent(b)}`),
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    };
  });

  // Next.js writes each url into <loc> verbatim, so escape it here: the
  // compare canonicals carry `&` between their query parameters.
  return [
    ...staticPages,
    ...comparisonPages,
    ...countryPages,
    ...conditionsPages,
    ...organizationPages,
    ...blogPages,
  ].map((entry) => ({ ...entry, url: escapeSitemapUrl(entry.url) }));
}
