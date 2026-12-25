import assert from "node:assert/strict";
import test from "node:test";

import {
  PAGE_REFRESH_BUDGET_MS,
  PAGE_REFRESH_CONCURRENCY,
  PAGE_REFRESH_MIN_SLOT_MS,
  PAGE_REFRESH_REQUEST_TIMEOUT_MS,
  pageRefreshOutcome,
  pageRefreshTargets,
  refreshPages,
  type PageRefreshTarget,
} from "./page-refresh";

const ORIGIN = "https://civicaatlas.org";
const TOKEN = "deployment-token";

test("refresh targets keep cacheable same-origin pages in priority order", () => {
  const targets = pageRefreshTargets(
    [
      { url: `${ORIGIN}/country/france/constitution`, priority: 0.7 },
      { url: `${ORIGIN}/`, priority: 1 },
      { url: `${ORIGIN}/country/france`, priority: 0.9 },
      { url: `${ORIGIN}/country/france/`, priority: 0.4 },
      { url: `${ORIGIN}/compare?c=france&c=spain`, priority: 0.6 },
      { url: `${ORIGIN}/compare`, priority: 0.6 },
      { url: `${ORIGIN}/atlas`, priority: 0.95 },
      { url: `${ORIGIN}/admin/messages`, priority: 0.1 },
      { url: "https://example.test/country/france", priority: 1 },
      { url: "not a url", priority: 1 },
      { url: `${ORIGIN}/blog/a-post` },
    ],
    ORIGIN,
  );
  assert.deepEqual(
    targets.map(({ path, priority }) => [path, priority]),
    [
      ["/", 1],
      ["/atlas", 0.95],
      ["/country/france", 0.9],
      ["/country/france/constitution", 0.7],
      ["/blog/a-post", 0.5],
    ],
  );
  assert.equal(targets[2]!.url, `${ORIGIN}/country/france`);
});

function target(path: string): PageRefreshTarget {
  return { url: `${ORIGIN}${path}`, path };
}

function fakeClock() {
  let time = 0;
  return {
    now: () => time,
    sleep: async (ms: number) => {
      time += ms;
    },
    advance: (ms: number) => {
      time += ms;
    },
  };
}

/** The host's answer when the request itself rendered the page. */
function rendered(status = 200): Response {
  return new Response(null, {
    status,
    headers: { "x-vercel-cache": "REVALIDATED" },
  });
}

/**
 * A page cache that follows the host's rules: a HEAD request with the token
 * renders the page and replaces its copy only when the render succeeds.
 */
function pageCache(paths: readonly string[], broken: readonly string[] = []) {
  const copies = new Map(paths.map((path) => [path, "yesterday"]));
  const fetcher = (async (url: string | URL, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    const headers = new Headers(init?.headers);
    if (init?.method !== "HEAD" || headers.get("x-prerender-revalidate") !== TOKEN) {
      return new Response(null, { headers: { "x-vercel-cache": "HIT" } });
    }
    if (broken.includes(path)) return new Response(null, { status: 500 });
    copies.set(path, "today");
    return rendered();
  }) as typeof fetch;
  return { copies, fetcher };
}

test("refresh bounds concurrency, paces each slot, and counts outcomes", async () => {
  const clock = fakeClock();
  let inFlight = 0;
  let maxInFlight = 0;
  const seen: string[] = [];
  const statuses: Record<string, number> = { "/b": 404, "/d": 308 };
  const fetcher = (async (url: string | URL, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    seen.push(path);
    assert.equal(init?.redirect, "manual");
    assert.equal(init?.cache, "no-store");
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await Promise.resolve();
    clock.advance(100);
    inFlight -= 1;
    if (path === "/f") throw new TypeError("fetch failed");
    return rendered(statuses[path]);
  }) as typeof fetch;

  const result = await refreshPages(
    ["/a", "/b", "/c", "/d", "/e", "/f"].map(target),
    {
      regenerationToken: TOKEN,
      fetcher,
      now: clock.now,
      sleep: clock.sleep,
      concurrency: 2,
      minSlotMs: 1_000,
    },
  );

  assert.equal(maxInFlight, 2);
  assert.deepEqual(seen.sort(), ["/a", "/b", "/c", "/d", "/e", "/f"]);
  assert.deepEqual(
    {
      ...result,
      failedPaths: [...result.failedPaths].sort(),
      unrefreshedPaths: [...result.unrefreshedPaths].sort(),
    },
    {
      targets: 6,
      attempted: 6,
      refreshed: 3,
      failed: 3,
      skipped: 0,
      // Six one-second slots over two workers.
      durationMs: 3_000,
      failureStatuses: { "404": 1, "308": 1, network: 1 },
      failedPaths: ["/b", "/d", "/f"],
      unrefreshedPaths: ["/b", "/d", "/f"],
    },
  );
});

test("a full rebuild that outlasts its budget leaves every unreached page cached", async () => {
  const clock = fakeClock();
  const paths = Array.from({ length: 1_219 }, (_, index) => `/page-${index}`);
  const { copies, fetcher } = pageCache(paths);
  const seen: string[] = [];
  const report = await refreshPages(paths.map(target), {
    regenerationToken: TOKEN,
    fetcher: (async (url: string | URL, init?: RequestInit) => {
      seen.push(new URL(String(url)).pathname);
      return fetcher(url, init);
    }) as typeof fetch,
    now: clock.now,
    sleep: clock.sleep,
    concurrency: 1,
    minSlotMs: 1_000,
  });

  assert.equal(report.attempted, PAGE_REFRESH_BUDGET_MS / 1_000);
  assert.equal(report.skipped, paths.length - report.attempted);
  // Pages are taken in order; the rest were never requested or marked stale.
  assert.deepEqual(seen, paths.slice(0, report.attempted));
  assert.deepEqual(report.unrefreshedPaths, paths.slice(report.attempted));
  assert.deepEqual(
    [...copies].filter(([, copy]) => copy === "yesterday").map(([path]) => path),
    report.unrefreshedPaths,
  );
  assert.equal(pageRefreshOutcome(report).ok, true);
});

test("a failed render keeps the previous copy and is reported", async () => {
  const { copies, fetcher } = pageCache(["/a", "/down"], ["/down"]);
  const report = await refreshPages(["/a", "/down"].map(target), {
    regenerationToken: TOKEN,
    fetcher,
    sleep: async () => {},
  });
  assert.deepEqual([...copies], [["/a", "today"], ["/down", "yesterday"]]);
  assert.deepEqual(report.failureStatuses, { "500": 1 });
  assert.deepEqual(report.failedPaths, ["/down"]);
  assert.deepEqual(pageRefreshOutcome(report), {
    ok: false,
    outcome: "pages_not_refreshed",
    httpStatus: 502,
  });
});

test("an answer served from the cache is a failure, so a rejected token cannot pass", async () => {
  const { copies, fetcher } = pageCache(["/a", "/b"]);
  const report = await refreshPages(["/a", "/b"].map(target), {
    regenerationToken: "another-deployment",
    fetcher,
    sleep: async () => {},
  });
  assert.deepEqual([...copies.values()], ["yesterday", "yesterday"]);
  assert.equal(report.refreshed, 0);
  assert.deepEqual(report.failureStatuses, { "cache-hit": 2 });
  assert.equal(pageRefreshOutcome(report).outcome, "refresh_unavailable");
  await assert.rejects(refreshPages([target("/a")], { regenerationToken: "" }));
});

test("a timed-out request is a failure, not a crash", async () => {
  const fetcher = (async () => {
    const error = new Error("timed out");
    error.name = "TimeoutError";
    throw error;
  }) as typeof fetch;
  const result = await refreshPages([target("/slow")], {
    regenerationToken: TOKEN,
    fetcher,
    sleep: async () => {},
  });
  assert.deepEqual(result.failureStatuses, { timeout: 1 });
  assert.equal(result.refreshed, 0);
});

test("the production run fits its function limit with room to finalize", () => {
  // maxDuration is 800s; the last request may start just before the budget.
  assert.ok(PAGE_REFRESH_BUDGET_MS + PAGE_REFRESH_REQUEST_TIMEOUT_MS <= 700_000);
  // At most two renders start per second: well under the 600/minute firewall.
  assert.ok((PAGE_REFRESH_CONCURRENCY * 1_000) / PAGE_REFRESH_MIN_SLOT_MS <= 2);
});

test("the run succeeds while failures stay within 1% of attempted pages", () => {
  const outcome = (failed: number) =>
    pageRefreshOutcome({
      targets: 829,
      attempted: 829,
      refreshed: 829 - failed,
      failed,
      skipped: 0,
      durationMs: 1,
      failureStatuses: {},
      failedPaths: [],
      unrefreshedPaths: [],
    }).outcome;
  assert.equal(outcome(8), "completed");
  assert.equal(outcome(9), "pages_not_refreshed");
  assert.equal(outcome(829), "refresh_unavailable");
});
