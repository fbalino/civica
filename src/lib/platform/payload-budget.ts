/**
 * Upper bounds for what one page sends to a reader: the HTML document and the
 * React Server Component (RSC) payload fetched on client navigation. Bytes are
 * uncompressed, so a limit does not move with the host's compression.
 */
export const PAYLOAD_BUDGET_VERSION = "civica-payload-budget/v1";

export interface PayloadSize {
  html: number;
  rsc: number;
}

export interface PayloadBudget extends PayloadSize {
  /** A route pattern; `[x]` stands for one path segment. */
  route: string;
  /** A real address to request. Every page a build does not render needs one, or nothing measures it. */
  sample?: string;
}

export interface PayloadMeasurement extends PayloadSize {
  path: string;
}

/** Applies to every page without its own entry. */
export const DEFAULT_PAYLOAD_BUDGET: PayloadSize = { html: 300_000, rsc: 150_000 };

/**
 * Pages that need more than the default, each about 15% above its measured
 * size on 2026-12-25; a pattern is measured on its largest known page. Lower a
 * limit when a page shrinks. Raise one only with a reason a reviewer can
 * check; a page usually outgrows its limit because a whole database row, or a
 * field no reader sees, reached a client component.
 */
export const PAYLOAD_BUDGETS: readonly PayloadBudget[] = [
  // These pages of the design system draw every state of a chart family at
  // once, each with its table. No reader page links to them but its index.
  { route: "/design-system/world", html: 1_115_000, rsc: 500_000 },
  { route: "/design-system/time", html: 915_000, rsc: 535_000 },
  // Four forms draw a whole world of countries here.
  { route: "/design-system/distribution", html: 950_000, rsc: 540_000 },
  // Eleven forms of who holds power, two of them for lists and comparisons.
  { route: "/design-system/power", html: 665_000, rsc: 370_000 },
  // Every state of a source card, a source mark, and an information note.
  { route: "/design-system/sources", html: 332_000, rsc: 184_000 },
  // Every sovereign state as a tile and a link, every head of government as a
  // dot with its table, and a year of votes, all of it in the page.
  { route: "/", html: 490_000, rsc: 180_000 },
  // Every past vote, and since the calendar follows the country pages also the
  // 169 days and months the Factbook expects, drawn, in a table, and by country.
  { route: "/elections", html: 1_960_000, rsc: 625_000 },
  // A world map and eight diagrams, each with the table that says what it draws.
  { route: "/elections/systems", html: 575_000, rsc: 290_000 },
  { route: "/civica-conditions", html: 1_110_000, rsc: 640_000 },
  { route: "/civica-conditions/releases/[releaseId]", html: 1_110_000, rsc: 640_000, sample: "/civica-conditions/releases/conditions-production-20260729-v1" },
  { route: "/parties", html: 745_000, rsc: 430_000 },
  // Every leader twice: as a dot with its table, and in the list readers search.
  { route: "/leaders", html: 785_000, rsc: 515_000 },
  { route: "/civica-index/methodology/pulse/backtest", html: 580_000, rsc: 120_000 },
  { route: "/rankings", html: 720_000, rsc: 220_000 },
  { route: "/api-docs", html: 640_000, rsc: 285_000 },
  // The table under the map has every layer, and each country its reading.
  { route: "/atlas", html: 365_000, rsc: 187_000 },
  { route: "/methodology/provenance-coverage", html: 380_000, rsc: 225_000 },
  // Every change as a dot, the largest as rows, and all of them in the table.
  { route: "/governance-change", html: 435_000, rsc: 245_000 },
  // Every country's estimate and interval on five measures, drawn in the HTML;
  // the payload behind it is the bare figures.
  { route: "/governance-evidence", html: 440_000, rsc: 150_000 },
  { route: "/about", html: 305_000, rsc: 155_000 },
  { route: "/country", html: 310_000, rsc: 125_000 },
  // A world map of the members with its table, and the searchable list of them.
  // The redesign drew that map; until 2026-12-25 the limit was the older page's,
  // and no check had measured the new one.
  { route: "/organizations/[slug]", html: 275_000, rsc: 124_000, sample: "/organizations/un" },
  // The whole of a country: who governs it, five charts, every fact with its
  // sources compared, and then the Factbook. Its figures cross to the browser
  // as data, not as marks (src/app/(reader)/country/[slug]/_sections/figures.tsx).
  { route: "/country/[slug]", html: 1_120_000, rsc: 500_000, sample: "/country/russia" },
  // Draws every state on up to ten publishers' scales, with the table of each
  // figure. The figures of the states cross to the browser once, as data
  // (civica-data/_sections/figures.tsx); measured on 2026-12-25 at 611 and 242 KB.
  {
    route: "/country/[slug]/civica-data",
    html: 705_000,
    rsc: 280_000,
    sample: "/country/india/civica-data",
  },
  // The same reader as /constitution/[country], now with the clause numbers of
  // the text and the topics beside each article.
  {
    route: "/country/[slug]/constitution",
    html: 2_230_000,
    rsc: 1_135_000,
    sample: "/country/india/constitution",
  },
  {
    route: "/constitution/[country]",
    html: 2_230_000,
    rsc: 1_135_000,
    sample: "/constitution/india",
  },
  // The same page as /governance-change, for a series of fewer years: every
  // change as a dot, the largest as rows, and all of them in the table.
  {
    route: "/governance-change/[series]",
    html: 310_000,
    rsc: 108_000,
    sample: "/governance-change/rule-of-law",
  },
  {
    route: "/governance-evidence/[country]",
    html: 211_000,
    rsc: 112_000,
    sample: "/governance-evidence/united-states",
  },
  // Twenty-five events, each with every classifier's stated reason.
  { route: "/civica-index/pulse-changelog", html: 410_000, rsc: 168_000, sample: "/civica-index/pulse-changelog" },
  { route: "/civica-index/corrections", html: 99_000, rsc: 50_000, sample: "/civica-index/corrections" },
  { route: "/report-data-issue", html: 72_000, rsc: 35_000, sample: "/report-data-issue" },
  {
    route: "/country/methodology/reconciliation/disputes",
    html: 216_000,
    rsc: 113_000,
    sample: "/country/methodology/reconciliation/disputes",
  },
  // The limit fits a page of results. The address has no search in it, because
  // a search is counted against its sender in the database.
  { route: "/constitution/search", html: 142_000, rsc: 79_000, sample: "/constitution/search" },
  // Three of the largest records side by side in eight sections. The redesign
  // draws every seat of six chambers, the five measures on their scales, and
  // five histories, each with its table; the drawing of the seats alone is a
  // fifth of the page.
  {
    route: "/compare",
    html: 810_000,
    rsc: 388_000,
    sample: "/compare?c=united-states&c=india&c=brazil",
  },
];

/**
 * Whether an oversized page fails the build. A pull request's preview builds
 * with live data and does fail, so a change that bloats a page is caught
 * before it merges. The production build only reports: its code has passed
 * that check, so what is left is growth in the data since then. When the data
 * alone outgrows a limit, the next pull request raises that limit.
 */
export function payloadBudgetBlocksBuild(
  env: Readonly<Record<string, string | undefined>>,
): boolean {
  return env.VERCEL_ENV !== "production";
}

/**
 * Whether finding no pages at all fails the build. Everywhere but Vercel it
 * means the check is broken. Vercel's build moves the prerendered pages out of
 * `.next/server/app`, so there it is reported and must not stop a deploy; the
 * GitHub build measures the same pages.
 */
export function unmeasuredPayloadsBlockBuild(
  env: Readonly<Record<string, string | undefined>>,
): boolean {
  return env.VERCEL !== "1";
}

function routePattern(route: string): RegExp {
  return new RegExp(`^${route.replace(/\[[^\]]+\]/g, "[^/]+")}$`);
}

/** The limit for one path; an exact route wins over a pattern. */
export function payloadBudgetFor(path: string): PayloadSize {
  const pathname = path.split("?")[0];
  return (
    PAYLOAD_BUDGETS.find((budget) => budget.route === pathname) ??
    PAYLOAD_BUDGETS.find((budget) => routePattern(budget.route).test(pathname)) ??
    DEFAULT_PAYLOAD_BUDGET
  );
}

/**
 * The limits nothing was measured against. A page rendered on its first visit
 * has no file after a build, so without this list a check of the build reads
 * as if it had covered it.
 */
export function unmeasuredBudgets(measurements: readonly PayloadMeasurement[]): PayloadBudget[] {
  const paths = measurements.map(({ path }) => path.split("?")[0]);
  return PAYLOAD_BUDGETS.filter(({ route }) => !paths.some((path) => path === route || routePattern(route).test(path)));
}

/** One line per payload over its limit; empty when every page fits. */
export function payloadBudgetErrors(
  measurements: readonly PayloadMeasurement[],
): string[] {
  return measurements.flatMap((measured) => {
    const budget = payloadBudgetFor(measured.path);
    return (["html", "rsc"] as const)
      .filter((kind) => measured[kind] > budget[kind])
      .map(
        (kind) =>
          `${measured.path}: ${kind.toUpperCase()} is ${measured[kind].toLocaleString("en-US")} bytes, over the ${budget[kind].toLocaleString("en-US")}-byte limit`,
      );
  });
}

export interface ScriptBudget {
  /** The page's folder under `src/app`, with its route groups. */
  page: string;
  /** Bytes of script it may add to what every page loads, uncompressed. */
  limit: number;
}

export interface ScriptMeasurement {
  page: string;
  bytes: number;
}

/**
 * The pages of a country are the heaviest on the site and render on demand, so
 * nothing above measures them in a build. Their scripts it can: each limit is
 * about 15% above the size on 2026-12-25. A page usually outgrows it because a
 * component imports one function from a module that also loads a catalogue, or
 * because a part few readers open is loaded for everyone.
 */
export const SCRIPT_BUDGETS: readonly ScriptBudget[] = [
  { page: "(reader)/country/[slug]", limit: 376_000 },
  { page: "(reader)/country/[slug]/civica-data", limit: 292_000 },
  { page: "(reader)/country/[slug]/constitution", limit: 239_000 },
];

/** One line per page over its script limit. */
export function scriptBudgetErrors(measurements: readonly ScriptMeasurement[]): string[] {
  return measurements.flatMap(({ page, bytes }) => {
    const limit = SCRIPT_BUDGETS.find((budget) => budget.page === page)?.limit ?? Infinity;
    return bytes > limit ? [`${page}: scripts are ${bytes.toLocaleString("en-US")} bytes, over the ${limit.toLocaleString("en-US")}-byte limit`] : [];
  });
}
