import type { MetadataRoute } from "next";

import { isLivePagePath } from "@/lib/platform/cache-consistency";
import { SITE_URL } from "@/lib/site";
import { unescapeSitemapUrl } from "@/lib/seo/sitemap-xml";

/**
 * PLT-033 / APR-D179 — scheduled page rebuild.
 *
 * `operations.refresh-pages` runs nightly at 07:00 UTC. It regenerates only
 * the pages whose data changed (`page-rebuild-plan.ts`), so the database does
 * its rendering in one bounded window and no visit ever triggers a rebuild.
 *
 * Each page is regenerated in place: a HEAD request carrying the deployment's
 * regeneration token renders the page and replaces its cached copy only when
 * the render succeeds. Readers get the previous copy until then, so a page
 * that failed, or that the run did not reach, keeps being served from the
 * cache and is retried the next night. This is the request
 * `res.revalidate()` sends. `revalidatePath()` cannot do this job: a route
 * handler applies it only after the handler has returned, so pages requested
 * inside the run would still be the old copies, and every one of them would
 * then be rebuilt by its next visitor.
 *
 * Each worker spends at least `PAGE_REFRESH_MIN_SLOT_MS` per page, so at most
 * two renders start per second. That keeps the 0.25-CU database and the
 * 600-per-minute firewall ceiling well clear. A time budget stops new
 * requests early enough for the job to finish inside its function limit.
 */
export const PAGE_REFRESH_CONCURRENCY = 4;
export const PAGE_REFRESH_MIN_SLOT_MS = 2_000;
export const PAGE_REFRESH_REQUEST_TIMEOUT_MS = 45_000;
export const PAGE_REFRESH_BUDGET_MS = 650_000;
export const PAGE_REFRESH_USER_AGENT = "CivicaPageRefresh/1.0";

/** Next.js and Vercel regenerate a cached page when this carries the token. */
const REGENERATE_HEADER = "x-prerender-revalidate";

/** Cache results that mean this request rendered the page. */
const RENDERED_CACHE_RESULTS = new Set(["REVALIDATED", "MISS"]);

export interface PageRefreshTarget {
  url: string;
  path: string;
}

const MAX_REPORTED_PATHS = 25;

function cacheResult(response: Response): string {
  return (
    response.headers.get("x-vercel-cache") ??
    response.headers.get("x-nextjs-cache") ??
    "none"
  ).toUpperCase();
}

/**
 * Select the sitemap URLs that the page cache can serve: same origin, no
 * query string, and not a request-live page. Higher sitemap priority comes
 * first.
 */
export function pageRefreshTargets(
  entries: MetadataRoute.Sitemap,
  origin: string = SITE_URL,
): Array<PageRefreshTarget & { priority: number }> {
  const canonical = new URL(origin).origin;
  const byPath = new Map<string, PageRefreshTarget & { priority: number }>();
  for (const entry of entries) {
    let url: URL;
    try {
      // The sitemap escapes its URLs for XML; request the real URL.
      url = new URL(unescapeSitemapUrl(entry.url));
    } catch {
      continue;
    }
    if (url.origin !== canonical || url.search || url.hash) continue;
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (isLivePagePath(path)) continue;
    const priority =
      typeof entry.priority === "number" && Number.isFinite(entry.priority)
        ? entry.priority
        : 0.5;
    const existing = byPath.get(path);
    if (!existing || existing.priority < priority) {
      byPath.set(path, { url: `${canonical}${path}`, path, priority });
    }
  }
  return [...byPath.values()].sort(
    (left, right) =>
      right.priority - left.priority || left.path.localeCompare(right.path),
  );
}

export interface PageRefreshOptions {
  /** This deployment's token (`page-regeneration-token.ts`). */
  regenerationToken: string;
  fetcher?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  concurrency?: number;
  minSlotMs?: number;
  requestTimeoutMs?: number;
  budgetMs?: number;
}

export interface PageRefreshReport {
  targets: number;
  attempted: number;
  refreshed: number;
  /** Requests that did not render the page: its previous copy stays cached. */
  failed: number;
  /** Targets the time budget did not reach: their previous copies stay too. */
  skipped: number;
  durationMs: number;
  failureStatuses: Record<string, number>;
  /** Paths of failed requests, bounded for the run report. */
  failedPaths: string[];
  /**
   * Every target path that failed or was not reached. APR-D179 stores a page
   * group's fingerprint only when none of its paths is listed here.
   */
  unrefreshedPaths: string[];
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Regenerate each target in order with bounded concurrency, pacing, a
 * per-request timeout, and an overall budget. Only a 200 that this request
 * rendered counts: a response served from the cache (a rejected token), a
 * redirect, or any other status is a failure.
 */
export async function refreshPages(
  targets: readonly PageRefreshTarget[],
  options: PageRefreshOptions,
): Promise<PageRefreshReport> {
  if (!options.regenerationToken) {
    throw new Error("Page refresh needs this deployment's regeneration token");
  }
  const fetcher = options.fetcher ?? fetch;
  const now = options.now ?? (() => Date.now());
  const sleep = options.sleep ?? defaultSleep;
  const concurrency = Math.max(1, options.concurrency ?? PAGE_REFRESH_CONCURRENCY);
  const minSlotMs = Math.max(0, options.minSlotMs ?? PAGE_REFRESH_MIN_SLOT_MS);
  const requestTimeoutMs =
    options.requestTimeoutMs ?? PAGE_REFRESH_REQUEST_TIMEOUT_MS;
  const budgetMs = options.budgetMs ?? PAGE_REFRESH_BUDGET_MS;
  const startedAt = now();
  const failureStatuses: Record<string, number> = {};
  const failedPaths: string[] = [];
  let next = 0;

  /** Null when the page was rendered, otherwise the reason it was not. */
  const regenerate = async (target: PageRefreshTarget): Promise<string | null> => {
    try {
      const response = await fetcher(target.url, {
        method: "HEAD",
        headers: {
          "user-agent": PAGE_REFRESH_USER_AGENT,
          [REGENERATE_HEADER]: options.regenerationToken,
        },
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
      if (response.status !== 200) return String(response.status);
      const result = cacheResult(response);
      return RENDERED_CACHE_RESULTS.has(result) ? null : `cache-${result.toLowerCase()}`;
    } catch (error) {
      return error instanceof Error && error.name === "TimeoutError"
        ? "timeout"
        : "network";
    }
  };

  const worker = async () => {
    while (next < targets.length && now() - startedAt < budgetMs) {
      const target = targets[next++]!;
      const slotStartedAt = now();
      const failure = await regenerate(target);
      if (failure) {
        failureStatuses[failure] = (failureStatuses[failure] ?? 0) + 1;
        failedPaths.push(target.path);
      }
      const remaining = minSlotMs - (now() - slotStartedAt);
      if (remaining > 0) await sleep(remaining);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, targets.length) }, worker),
  );
  return {
    targets: targets.length,
    attempted: next,
    refreshed: next - failedPaths.length,
    failed: failedPaths.length,
    skipped: targets.length - next,
    durationMs: now() - startedAt,
    failureStatuses,
    failedPaths: failedPaths.slice(0, MAX_REPORTED_PATHS),
    unrefreshedPaths: [
      ...failedPaths,
      ...targets.slice(next).map((target) => target.path),
    ],
  };
}

/** A run fails when more than this share of attempted pages did not refresh. */
export const PAGE_REFRESH_MAX_FAILURE_RATE = 0.01;

/**
 * Every failed page is counted and reported. The run itself fails (HTTP 502,
 * a non-retryable outcome) when no page refreshed or more than 1% of the
 * attempted pages did not, so `operations.pipeline-alerts` raises it.
 */
export function pageRefreshOutcome(report: PageRefreshReport): {
  ok: boolean;
  outcome: "completed" | "refresh_unavailable" | "pages_not_refreshed";
  httpStatus: 200 | 502;
} {
  if (report.attempted > 0 && report.refreshed === 0) {
    return { ok: false, outcome: "refresh_unavailable", httpStatus: 502 };
  }
  if (report.failed > report.attempted * PAGE_REFRESH_MAX_FAILURE_RATE) {
    return { ok: false, outcome: "pages_not_refreshed", httpStatus: 502 };
  }
  return { ok: true, outcome: "completed", httpStatus: 200 };
}
