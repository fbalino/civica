export const QUERY_BUDGET_CONTRACT_VERSION = "civica-query-budget/v1";

export type QueryBudgetDomain =
  | "country"
  | "constitution"
  | "indicator"
  | "index"
  | "pulse";

export interface QueryBudget {
  id: string;
  domain: QueryBudgetDomain;
  reader: string;
  sourceFiles: readonly string[];
  fixture: {
    label: string;
    countrySlug?: string;
    query?: string;
  };
  requiredIndexes: readonly string[];
  maxReturnedRows: number;
  executionP95BudgetMs: number;
  boundedReadShape: string;
}

/**
 * Representative, production-sized database read profiles. The live runner
 * executes only the matching SELECT under EXPLAIN ANALYZE; this contract keeps
 * the reader route, index ownership, maximum result set, and p95 budget
 * reviewable without requiring database credentials in CI.
 */
export const QUERY_BUDGETS: readonly QueryBudget[] = [
  {
    id: "country-facts-high-cardinality",
    domain: "country",
    reader: "/country/[slug] factbook and country export",
    sourceFiles: [
      "src/lib/db/queries-factbook.ts",
      "src/lib/factbook/reconcile/api.ts",
    ],
    fixture: { label: "largest current fact set", countrySlug: "spain" },
    requiredIndexes: ["idx_country_facts_jurisdiction"],
    maxReturnedRows: 250,
    executionP95BudgetMs: 50,
    boundedReadShape:
      "A jurisdiction-keyed set read returns facts in one query; fact rows never trigger per-row source or statement queries.",
  },
  {
    id: "constitution-search-corpus",
    domain: "constitution",
    reader: "/api/constitution/search",
    sourceFiles: ["src/lib/db/queries-constitution-search.ts"],
    fixture: { label: "full passage corpus phrase search", query: "freedom of expression" },
    requiredIndexes: ["idx_constitution_passages_search"],
    maxReturnedRows: 21,
    executionP95BudgetMs: 100,
    boundedReadShape:
      "One GIN-backed passage search limits each response to 20 results plus one cursor sentinel; full corpus text is not selected.",
  },
  {
    id: "indicator-history-high-cardinality",
    domain: "indicator",
    reader: "/api/countries/[slug]/indicator-history",
    sourceFiles: ["src/lib/db/queries-indicators.ts"],
    fixture: { label: "largest country history", countrySlug: "afghanistan" },
    requiredIndexes: ["idx_indicator_history_jur_dim"],
    maxReturnedRows: 500,
    executionP95BudgetMs: 50,
    boundedReadShape:
      "One jurisdiction lookup and one jurisdiction-keyed history scan feed all series; in-memory grouping is bounded by the 500-row response ceiling.",
  },
  {
    id: "index-release-rankings",
    domain: "index",
    reader: "/api/v1/index/rankings",
    sourceFiles: [
      "src/app/api/v1/index/rankings/route.ts",
      "src/lib/ci/release-store.ts",
    ],
    fixture: { label: "current complete Index release" },
    requiredIndexes: ["idx_ci_composite_quarter_rank"],
    maxReturnedRows: 250,
    executionP95BudgetMs: 50,
    boundedReadShape:
      "The post-migration reader selects one release by pointer; its live pre-migration counterpart is set-wise, rank-ordered, and capped by the public 250-row limit rather than filtered in memory.",
  },
  {
    id: "pulse-publication-panel",
    domain: "pulse",
    reader: "/api/v1/pulse/[country_slug]/dimensions",
    sourceFiles: ["src/lib/db/queries-pulse-v2.ts"],
    fixture: { label: "current five-dimension Pulse score panel" },
    requiredIndexes: ["idx_pulse_dim_history_run_jurisdiction_dimension"],
    maxReturnedRows: 1500,
    executionP95BudgetMs: 100,
    boundedReadShape:
      "The post-migration reader validates one pointer-selected run as a complete fixed five-dimension panel; the pre-migration audit selects one newest immutable run and never scans history across runs or queries once per panel row.",
  },
  {
    id: "pulse-country-events-high-cardinality",
    domain: "pulse",
    reader: "country Pulse event context and changelog filters",
    sourceFiles: ["src/lib/db/queries-pulse-v2.ts"],
    fixture: { label: "largest current country event set", countrySlug: "turkey" },
    requiredIndexes: ["idx_pulse_v2_jurisdiction_date"],
    maxReturnedRows: 251,
    executionP95BudgetMs: 100,
    boundedReadShape:
      "Current events are jurisdiction-keyed, date-ordered, and request-capped; source attribution is fetched as one set for the selected event IDs.",
  },
  {
    id: "pulse-changelog-reader-page",
    domain: "pulse",
    reader: "/civica-index/pulse-changelog",
    sourceFiles: [
      "src/app/(reader)/civica-index/pulse-changelog/page.tsx",
      "src/app/(reader)/civica-index/pulse-changelog/query.ts",
      "src/lib/db/queries-pulse-v2.ts",
    ],
    fixture: { label: "global changelog with review outcomes" },
    requiredIndexes: ["idx_pulse_v2_published", "idx_pulse_v2_dimension"],
    maxReturnedRows: 25,
    executionP95BudgetMs: 500,
    boundedReadShape:
      "The reader requests one 25-event query page plus a cursor sentinel; URL filters are applied in SQL and the full ledger never crosses the RSC boundary.",
  },
  {
    id: "public-disputes-reader-page",
    domain: "country",
    reader: "/country/methodology/reconciliation/disputes",
    sourceFiles: [
      "src/app/(reader)/country/methodology/reconciliation/disputes/page.tsx",
      "src/app/(reader)/country/methodology/reconciliation/disputes/query.ts",
      "src/lib/db/queries-data-disputes.ts",
    ],
    fixture: { label: "public reconciliation conflicts with all filters" },
    requiredIndexes: ["idx_disputes_status_kind", "idx_disputes_factkey"],
    maxReturnedRows: 50,
    executionP95BudgetMs: 500,
    boundedReadShape:
      "SQL filters and ranks raw dispute pairs, then selects at most 50 consolidated fact conflicts for the reader page; aggregate counts and top-eight filter distributions are bounded metadata. One batched read of the records behind those at most 50 facts gives the figure the site shows.",
  },
] as const;

const REQUIRED_DOMAINS: readonly QueryBudgetDomain[] = [
  "country",
  "constitution",
  "indicator",
  "index",
  "pulse",
];

export function queryBudgetContractErrors(
  budgets: readonly QueryBudget[] = QUERY_BUDGETS,
): string[] {
  const errors: string[] = [];
  const seenIds = new Set<string>();
  const seenDomains = new Set<QueryBudgetDomain>();

  for (const budget of budgets) {
    if (!/^[a-z0-9-]+$/.test(budget.id))
      errors.push(`${budget.id}: id must be kebab case`);
    if (seenIds.has(budget.id)) errors.push(`${budget.id}: duplicate id`);
    seenIds.add(budget.id);
    seenDomains.add(budget.domain);
    if (!budget.reader.trim()) errors.push(`${budget.id}: reader is required`);
    if (budget.sourceFiles.length === 0)
      errors.push(`${budget.id}: source files are required`);
    if (!budget.fixture.label.trim())
      errors.push(`${budget.id}: fixture label is required`);
    if (budget.requiredIndexes.length === 0)
      errors.push(`${budget.id}: at least one required index is required`);
    if (!Number.isInteger(budget.maxReturnedRows) || budget.maxReturnedRows <= 0)
      errors.push(`${budget.id}: maximum returned rows must be a positive integer`);
    if (
      !Number.isFinite(budget.executionP95BudgetMs) ||
      budget.executionP95BudgetMs <= 0
    )
      errors.push(`${budget.id}: p95 budget must be positive`);
    if (!budget.boundedReadShape.trim())
      errors.push(`${budget.id}: bounded read shape is required`);
  }

  for (const domain of REQUIRED_DOMAINS) {
    if (!seenDomains.has(domain)) errors.push(`missing ${domain} budget`);
  }
  return errors;
}

export interface PageQueryBudget {
  /** Maximum total SQL queries for one render of the loader set. */
  maxQueries: number;
  /** Per-table upper bounds that prevent duplicate reads from creeping back. */
  maxPerTable?: Readonly<Record<string, number>>;
}

/**
 * Per-render SQL query budgets enforced offline with a stub database in
 * `src/lib/platform/page-query-budget.test.ts`.
 */
export const PAGE_QUERY_BUDGETS: Readonly<Record<string, PageQueryBudget>> = {
  compareTwoCountries: {
    maxQueries: 36,
    maxPerTable: {
      elections: 1,
      election_results: 1,
      legislature_parties: 1,
    },
  },
  compareThreeCountries: {
    maxQueries: 44,
    maxPerTable: {
      elections: 1,
      election_results: 1,
      legislature_parties: 1,
    },
  },
  countryConstitutionTab: {
    maxQueries: 13,
    maxPerTable: {
      country_factbook_sections: 1,
      government_bodies: 1,
      jurisdictions: 2,
    },
  },
  countryTerritoryHeader: {
    maxQueries: 7,
    maxPerTable: {
      country_factbook_sections: 1,
      government_bodies: 1,
      legislature_parties: 0,
      elections: 0,
    },
  },
  countryFactbookTab: {
    maxQueries: 24,
    maxPerTable: {
      country_factbook_sections: 1,
      government_bodies: 1,
      jurisdictions: 2,
    },
  },
  leaderTermCount: {
    maxQueries: 1,
    maxPerTable: {
      terms: 1,
      offices: 0,
    },
  },
  atlasLayerData: {
    maxQueries: 3,
  },
} as const;
