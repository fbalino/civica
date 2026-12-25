import {
  pageRefreshOutcome,
  type PageRefreshReport,
  type PageRefreshTarget,
} from "@/lib/platform/page-refresh";
import {
  allCountryPagePaths,
  countryPageKey,
  fingerprintsToStore,
  isCountryPagePath,
  planPageRebuild,
  type CurrentFingerprints,
  type PageRebuildEntry,
  type PageRebuildForce,
  type StoredFingerprint,
} from "@/lib/platform/page-rebuild-plan";

/** The sitemap route is cached too; it is rebuilt with the non-country pages. */
export const SITEMAP_PATH = "/sitemap.xml";

/** Parse `?force=all` or `?force=<slug>[,<slug>]`. */
export function parsePageRebuildForce(value: string | null): PageRebuildForce {
  if (value === null) return { kind: "none" };
  if (value === "all") return { kind: "all" };
  return { kind: "countries", slugs: value.split(",") };
}

export interface PageRebuildDeps {
  readCurrent: () => Promise<CurrentFingerprints>;
  readStored: () => Promise<Map<string, StoredFingerprint>>;
  store: (entries: readonly PageRebuildEntry[]) => Promise<void>;
  /** Drop stored fingerprints for page groups that no longer exist. */
  forget: (pageKeys: readonly string[]) => Promise<void>;
  /** Drop the cached copy of an address that no longer has a page. */
  invalidate: (path: string) => void;
  /** Regenerate pages in place, in order, within the run's time budget. */
  refresh: (targets: readonly PageRefreshTarget[]) => Promise<PageRefreshReport>;
  now?: () => number;
  log?: Pick<Console, "warn" | "error">;
}

export interface PageRebuildRun {
  status: number;
  body: Record<string, unknown>;
}

/**
 * APR-D179 — one run of `operations.refresh-pages`: fingerprint, compare,
 * regenerate only the changed page groups, then store the fingerprints of the
 * groups whose pages all refreshed. No page is marked stale, so one that
 * failed or was not reached keeps its cached copy until the next run.
 */
export async function runPageRebuild(input: {
  /** Cacheable sitemap targets (`pageRefreshTargets(await sitemap())`). */
  targets: readonly PageRefreshTarget[];
  origin: string;
  dryRun: boolean;
  force: PageRebuildForce;
  deps: PageRebuildDeps;
}): Promise<PageRebuildRun> {
  const { targets, dryRun, force, deps } = input;
  const now = deps.now ?? (() => Date.now());
  const log = deps.log ?? console;
  const step = "operations.refresh-pages";

  const countryTargets = targets.filter((target) =>
    isCountryPagePath(target.path),
  ).length;
  if (countryTargets === 0) {
    // The sitemap had no country pages: a failed run, not a partial one.
    return {
      status: 500,
      body: { ok: false, outcome: "empty_result", step, dryRun, rowsRead: targets.length },
    };
  }

  const fingerprintStartedAt = now();
  const [current, stored] = await Promise.all([
    deps.readCurrent(),
    deps.readStored(),
  ]);
  const fingerprintMs = now() - fingerprintStartedAt;
  const plan = planPageRebuild(
    current,
    stored,
    new Set(targets.map((target) => target.path)),
    force,
  );

  // Site pages first, then one group at a time, so a run that reaches its
  // time budget leaves whole countries for the next night.
  const selected: PageRefreshTarget[] = [
    ...(plan.site
      ? [
          ...targets.filter((target) => !isCountryPagePath(target.path)),
          { url: `${input.origin}${SITEMAP_PATH}`, path: SITEMAP_PATH },
        ]
      : []),
    ...plan.groups.flatMap(({ paths }) =>
      paths.map((path) => ({ url: `${input.origin}${path}`, path })),
    ),
  ];
  const slugsToRebuild = new Set(plan.groups.map(({ slug }) => slug));

  const summary = {
    step,
    dryRun,
    force: force.kind,
    countryTargets,
    countriesChanged: slugsToRebuild.size,
    countriesUnchanged: current.countries.length - slugsToRebuild.size,
    sitePagesRebuilt: plan.site !== null,
    fingerprintMs,
  };

  if (plan.unknownSlugs.length > 0) {
    return {
      status: 400,
      body: {
        ok: false,
        outcome: "unknown_country",
        ...summary,
        rowsRead: targets.length,
        unknownForcedSlugs: plan.unknownSlugs,
      },
    };
  }
  if (dryRun) {
    return {
      status: 200,
      body: {
        ok: true,
        ...summary,
        rowsRead: targets.length,
        rebuildCountries: plan.groups.map(({ slug, group, reason }) => ({
          slug,
          group,
          reason,
        })),
        retiredCountries: plan.retiredSlugs,
        sitePagesReason: plan.site?.reason ?? null,
        pagesToRefresh: selected.length,
      },
    };
  }
  // A slug that no longer exists keeps serving its old cached pages until
  // invalidated; the next visit then renders the current 404 or redirect.
  if (plan.retiredSlugs.length > 0) {
    for (const slug of plan.retiredSlugs) {
      for (const path of allCountryPagePaths(slug)) deps.invalidate(path);
    }
    await deps.forget(plan.retiredSlugs.map(countryPageKey));
  }

  if (selected.length === 0) {
    return {
      status: 200,
      body: {
        ok: true,
        ...summary,
        rowsRead: targets.length,
        rowsWritten: 0,
        rowsRejected: 0,
        fingerprintsStored: 0,
      },
    };
  }

  const result = await deps.refresh(selected);
  const outcome = pageRefreshOutcome(result);
  const toStore = fingerprintsToStore(plan, new Set(result.unrefreshedPaths));
  await deps.store(toStore);

  if (result.skipped > 0) {
    log.warn(
      "[refresh-pages] time budget reached; the rest keep their cached copies until the next run " +
        JSON.stringify({ skipped: result.skipped, attempted: result.attempted }),
    );
  }
  if (result.failed > 0) {
    // Public URLs only; a failed page keeps serving its previous good copy.
    log.error(
      "[refresh-pages] pages not refreshed " +
        JSON.stringify({
          pagesFailed: result.failed,
          failureStatuses: result.failureStatuses,
          failedPaths: result.failedPaths,
        }),
    );
  }
  return {
    status: outcome.httpStatus,
    body: {
      ok: outcome.ok,
      outcome: outcome.ok ? undefined : outcome.outcome,
      ...summary,
      rowsRead: result.targets,
      rowsWritten: result.refreshed,
      rowsRejected: result.failed,
      fingerprintsStored: toStore.length,
      pagesLeftForNextRun: result.skipped,
      failureStatuses: result.failureStatuses,
      failedPaths: result.failedPaths,
      durationSec: Math.round(result.durationMs / 1000),
    },
  };
}
