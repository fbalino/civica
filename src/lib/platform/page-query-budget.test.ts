import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { neonConfig } from "@neondatabase/serverless";

import { classifyJurisdictionStatus } from "@/lib/jurisdictions/status-taxonomy";
import { PAGE_QUERY_BUDGETS, type PageQueryBudget } from "./query-budget";

// Install a request-scoped React.cache shim before importing query modules so
// per-render caching behaves as it does under Next.js Server Components.
const req = createRequire(import.meta.url);
const react = req("react") as { cache: <T extends (...args: never[]) => unknown>(fn: T) => T };
const cacheStores: Map<string, unknown>[] = [];
const originalReactCache = react.cache;
react.cache = (<T extends (...args: never[]) => unknown>(fn: T): T => {
  const store = new Map<string, unknown>();
  cacheStores.push(store);
  return ((...args: unknown[]) => {
    const key = JSON.stringify(args);
    if (store.has(key)) return store.get(key);
    const value = (fn as unknown as (...a: unknown[]) => unknown)(...args);
    store.set(key, value);
    return value;
  }) as unknown as T;
}) as typeof react.cache;

// Stub `server-only` so server-side query modules can be exercised in unit tests.
const serverOnlyPath = req.resolve("server-only");
req.cache[serverOnlyPath] = {
  id: serverOnlyPath,
  filename: serverOnlyPath,
  loaded: true,
  exports: {},
} as NodeModule;

function resetRequestCache() {
  for (const store of cacheStores) store.clear();
}

interface RecordedQuery {
  sql: string;
  table: string;
}

const state = {
  queries: [] as RecordedQuery[],
  inFlight: 0,
  maxConcurrency: 0,
  bodiesByCountry: new Map<string, { id: string; jurisdictionId: string; name: string; branch: string; chamberType: string; totalSeats: number; hierarchyLevel: number }[]>(),
  failTable: null as string | null,
};

function primaryTableOf(sqlText: string): string {
  const match = sqlText.match(/\bfrom\s+"?([a-z0-9_]+)"?/i);
  return match?.[1]?.toLowerCase() ?? "unknown";
}

function selectColumnNames(sqlText: string): string[] {
  const match = sqlText.match(/^select\s+([\s\S]+?)\s+from\s+/i);
  if (!match) return [];
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  const body = match[1];
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
    else if (ch === "," && depth === 0) {
      parts.push(body.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(body.slice(start));
  return parts.map((part, idx) => {
    const asMatch = part.match(/\bas\s+"?([a-z0-9_]+)"?\s*$/i);
    if (asMatch) return asMatch[1];
    if (/count\(\*\)/i.test(part)) return "count";
    if (/jsonb_build_object/i.test(part)) return "government";
    const colMatch = part.trim().match(/"?([a-z0-9_]+)"?\s*$/i);
    return colMatch?.[1] ?? `col_${idx}`;
  });
}

function stubRowsFor(table: string, sqlText: string, params: unknown[]): Record<string, unknown>[] {
  if (table === "jurisdictions") {
    const first = typeof params[0] === "string" ? params[0] : "uruguay";
    const slug =
      first === "jur-de" || first === "germany"
        ? "germany"
        : first === "jur-pr" || first === "puerto-rico"
          ? "puerto-rico"
          : "uruguay";
    const id = slug === "germany" ? "jur-de" : slug === "puerto-rico" ? "jur-pr" : "jur-uy";
    const iso3 = slug === "germany" ? "DEU" : slug === "puerto-rico" ? "PRI" : "URY";
    const status = classifyJurisdictionStatus({ slug, iso3 });
    return [
      {
        id,
        slug,
        name: slug === "germany" ? "Germany" : slug === "puerto-rico" ? "Puerto Rico" : "Uruguay",
        iso2: slug === "germany" ? "DE" : slug === "puerto-rico" ? "PR" : "UY",
        iso3,
        continent: slug === "germany" ? "Europe" : "Americas",
        type: status.type,
        government_type: "republic",
        government_type_detail: "presidential republic",
        population: 3400000,
        gdp_billions: 77,
        capital: "Montevideo",
        wikidata_qid: "Q77",
        status_source_ids: status.sourceIds,
        status_reviewed_at: status.reviewedAt,
        status_note: status.note,
        administering_jurisdiction_iso3: status.administeringJurisdictionIso3,
        status_disputed: status.disputed,
      },
    ];
  }
  if (table === "government_bodies") {
    const requested = params.filter((p): p is string => typeof p === "string" && p.startsWith("jur-"));
    const rows =
      requested.length > 0
        ? requested.flatMap((id) => state.bodiesByCountry.get(id) ?? [])
        : [...state.bodiesByCountry.values()].flat();
    return rows.map((b) => ({
      id: b.id,
      jurisdiction_id: b.jurisdictionId,
      name: b.name,
      branch: b.branch,
      chamber_type: b.chamberType,
      total_seats: b.totalSeats,
      hierarchy_level: b.hierarchyLevel,
    }));
  }
  if (table === "country_factbook_sections") {
    const id = params.find((p): p is string => typeof p === "string" && p.startsWith("jur-")) ?? "jur-uy";
    return [
      {
        id: `sec-${id}`,
        jurisdiction_id: id,
        section_name: "government",
        display_order: 1,
        section_data: { "Executive branch": { "chief of state": { text: "President Test" } } },
        government: { "Executive branch": { "chief of state": { text: "President Test" } } },
      },
    ];
  }
  if (table === "terms" && /count\(\*\)/i.test(sqlText)) {
    return [{ count: 14 }];
  }
  return [];
}

// Stub Neon's HTTP transport before `getDb()` initializes.
process.env.DATABASE_URL = "postgres://stub:stub@stub.local/stub";
neonConfig.fetchFunction = (async (_url: unknown, init?: RequestInit) => {
  state.inFlight += 1;
  state.maxConcurrency = Math.max(state.maxConcurrency, state.inFlight);
  // Yield a microtask + timer tick so concurrent Promise.all queries overlap.
  await new Promise((resolve) => setTimeout(resolve, 2));
  try {
    const payload = JSON.parse(String(init?.body ?? "{}")) as { query?: string; params?: unknown[] };
    const sqlText = payload.query ?? "";
    const table = primaryTableOf(sqlText);
    state.queries.push({ sql: sqlText, table });
    if (state.failTable === table) {
      return new Response(JSON.stringify({ message: `stubbed failure on ${table}` }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    }
    const cols = selectColumnNames(sqlText);
    const objects = stubRowsFor(table, sqlText, payload.params ?? []);
    const sample = objects[0] ?? {};
    const fields = cols.map((name) => {
      const value = sample[name];
      const dataTypeID =
        typeof value === "boolean"
          ? 16
          : typeof value === "number"
            ? 23
            : value !== null && typeof value === "object"
              ? 3802
              : 25;
      return { name, dataTypeID };
    });
    const headers = new Headers(init?.headers);
    const arrayMode = headers.get("neon-array-mode") === "true";
    const encode = (value: unknown) =>
      typeof value === "boolean"
        ? value ? "t" : "f"
        : value !== null && typeof value === "object"
          ? JSON.stringify(value)
          : value ?? null;
    const rows = arrayMode
      ? objects.map((obj) => cols.map((col) => (col in obj ? encode(obj[col]) : null)))
      : objects;
    return new Response(
      JSON.stringify({
        command: "SELECT",
        rowCount: rows.length,
        rows,
        fields,
        rowAsArray: arrayMode,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  } finally {
    state.inFlight -= 1;
  }
}) as typeof fetch;

function beginMeasure() {
  resetRequestCache();
  state.queries = [];
  state.inFlight = 0;
  state.maxConcurrency = 0;
  state.failTable = null;
}

function countsByTable(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { table } of state.queries) {
    counts[table] = (counts[table] ?? 0) + 1;
  }
  return counts;
}

function assertBudget(name: string, budget: PageQueryBudget) {
  const total = state.queries.length;
  const counts = countsByTable();
  assert.ok(
    total <= budget.maxQueries,
    `${name}: ran ${total} queries (budget <= ${budget.maxQueries}). By table: ${JSON.stringify(counts)}`,
  );
  for (const [table, max] of Object.entries(budget.maxPerTable ?? {})) {
    const actual = counts[table] ?? 0;
    assert.ok(
      actual <= max,
      `${name}: queried ${table} ${actual} times (budget <= ${max}). All counts: ${JSON.stringify(counts)}`,
    );
  }
}

const makeCountry = (id: string, slug: string, name: string, iso3: string) => ({
  id,
  slug,
  name,
  iso2: iso3.slice(0, 2),
  iso3,
  continent: "Americas",
  type: "sovereign_state",
  governmentType: "republic",
  governmentTypeDetail: "presidential republic",
  population: 3400000,
  gdpBillions: 77,
  capital: "Capital",
  wikidataQid: "Q1",
  jurisdictionStatus: {
    code: "sovereign_state" as const,
    label: "Sovereign state",
    note: null,
    disputed: false,
    administeringIso3: null,
  },
  governmentClassification: null,
});

test("compare loader stays within query budgets for 2 and 3 countries and isolates chamber failures", async () => {
  const { loadComparison } = await import("@/lib/compare/load-comparison");
  const uy = makeCountry("jur-uy", "uruguay", "Uruguay", "URY");
  const de = makeCountry("jur-de", "germany", "Germany", "DEU");
  const xk = makeCountry("jur-xk", "kosovo", "Kosovo", "XKX");
  state.bodiesByCountry.set("jur-uy", [
    { id: "body-uy", jurisdictionId: "jur-uy", name: "Chamber", branch: "legislative", chamberType: "lower", totalSeats: 99, hierarchyLevel: 1 },
  ]);
  state.bodiesByCountry.set("jur-de", [
    { id: "body-de", jurisdictionId: "jur-de", name: "Bundestag", branch: "legislative", chamberType: "lower", totalSeats: 630, hierarchyLevel: 1 },
  ]);
  state.bodiesByCountry.set("jur-xk", [
    { id: "body-xk", jurisdictionId: "jur-xk", name: "Assembly", branch: "legislative", chamberType: "lower", totalSeats: 120, hierarchyLevel: 1 },
  ]);

  beginMeasure();
  await loadComparison([uy, de] as unknown as Parameters<typeof loadComparison>[0]);
  assertBudget("compareTwoCountries", PAGE_QUERY_BUDGETS.compareTwoCountries);

  beginMeasure();
  await loadComparison([uy, de, xk] as unknown as Parameters<typeof loadComparison>[0]);
  assertBudget("compareThreeCountries", PAGE_QUERY_BUDGETS.compareThreeCountries);

  // Failure isolation: a party-composition failure marks chambers unavailable without breaking elections.
  beginMeasure();
  state.failTable = "legislature_parties";
  const result = await loadComparison([uy, de] as unknown as Parameters<typeof loadComparison>[0]);
  assert.equal(result.chambers.status, "unavailable");
  assert.equal(result.elections.status, "available");
});

test("country layout + tabs read Factbook sections and government bodies once per render and short-circuit territories", async () => {
  const { getJurisdictionBySlug } = await import("@/lib/db/queries-jurisdictions");
  const { getFactbookSections } = await import("@/lib/db/queries-factbook");
  const { getLegislatureForJurisdiction } = await import("@/lib/factbook/legislature");
  const { getCanonicalFactsForJurisdiction } = await import("@/lib/factbook/reconcile/api");
  const { getElectionOutlook } = await import("@/lib/db/queries-election-outlook");
  const { getGovernmentStructure, getLeaderTimeline, getLeaderTermCount } = await import("@/lib/db/queries-government");
  const { getConstitutionWithArticles } = await import("@/lib/db/queries-constitution");

  // 1. State with a legislative body: layout + constitution tab
  state.bodiesByCountry.set("jur-uy", [
    { id: "body-uy", jurisdictionId: "jur-uy", name: "Chamber", branch: "legislative", chamberType: "lower", totalSeats: 99, hierarchyLevel: 1 },
  ]);
  beginMeasure();
  const jur = await getJurisdictionBySlug("uruguay");
  assert.ok(jur);
  await Promise.all([
    getCanonicalFactsForJurisdiction(jur.id, ["population_total", "gdp_ppp_usd_billions", "vdem_row"]),
    getFactbookSections(jur.id),
    getLegislatureForJurisdiction(jur.id),
    getConstitutionWithArticles("uruguay"),
  ]);
  assertBudget("countryConstitutionTab", PAGE_QUERY_BUDGETS.countryConstitutionTab);

  // 2. State with a legislative body: layout + Factbook tab core loaders
  beginMeasure();
  const jur2 = await getJurisdictionBySlug("uruguay");
  assert.ok(jur2);
  await Promise.all([
    getCanonicalFactsForJurisdiction(jur2.id, ["population_total", "gdp_ppp_usd_billions", "vdem_row"]),
    getFactbookSections(jur2.id),
    getLegislatureForJurisdiction(jur2.id),
    getGovernmentStructure(jur2.id),
    getLeaderTimeline(jur2.id),
    getElectionOutlook(jur2.id),
  ]);
  assertBudget("countryFactbookTab", PAGE_QUERY_BUDGETS.countryFactbookTab);

  // 3. Territory with no legislative bodies: header skips party and election queries
  state.bodiesByCountry.set("jur-pr", []);
  beginMeasure();
  const pr = await getJurisdictionBySlug("puerto-rico");
  assert.ok(pr);
  await Promise.all([
    getCanonicalFactsForJurisdiction(pr.id, ["population_total"]),
    getFactbookSections(pr.id),
    getLegislatureForJurisdiction(pr.id),
  ]);
  assertBudget("countryTerritoryHeader", PAGE_QUERY_BUDGETS.countryTerritoryHeader);

  // 4. Data tab officeholder count runs a single count query
  beginMeasure();
  const count = await getLeaderTermCount("jur-uy");
  assert.equal(count, 14);
  assertBudget("leaderTermCount", PAGE_QUERY_BUDGETS.leaderTermCount);
});

test("atlas layer data reads all three tables in parallel", async () => {
  const { loadAtlasLayerData } = await import("@/lib/atlas/load-atlas-data");
  beginMeasure();
  await loadAtlasLayerData();
  assertBudget("atlasLayerData", PAGE_QUERY_BUDGETS.atlasLayerData);
  assert.equal(
    state.maxConcurrency,
    3,
    `expected all 3 atlas layer queries to run in parallel, saw max concurrency ${state.maxConcurrency}`,
  );
  react.cache = originalReactCache;
});
