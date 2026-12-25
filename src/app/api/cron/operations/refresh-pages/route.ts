import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import sitemap from "@/app/sitemap";
import { withCronJob } from "@/lib/api/cron-job";
import { pageRefreshTargets, refreshPages } from "@/lib/platform/page-refresh";
import { readPageRegenerationToken } from "@/lib/platform/page-regeneration-token";
import {
  parsePageRebuildForce,
  runPageRebuild,
} from "@/lib/platform/page-rebuild";
import {
  readCurrentPageFingerprints,
  readStoredPageFingerprints,
  forgetPageFingerprints,
  storePageFingerprints,
} from "@/lib/platform/page-fingerprints";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// No page request starts after 650s of refreshing and each times out after
// 45s, which leaves the cron boundary time to finalize.
export const maxDuration = 800;

/**
 * PLT-033 / APR-D179 — runs nightly at 07:00 UTC (04:00 in Uruguay), after
 * the nightly imports. It fingerprints the database content each country's
 * pages render, compares it with the fingerprint stored at that country's
 * last successful rebuild, and rebuilds only what changed: the country's
 * profile (its three tabs and Governance Evidence), its Constitution Explorer
 * page, or both. The roughly 80 non-country pages read too many tables to
 * fingerprint safely, so they are rebuilt every night.
 *
 * Pages are regenerated in place and never marked stale, so no visit triggers
 * a rebuild. A new fingerprint is stored only after its pages were
 * regenerated; a page that failed, or that a full rebuild did not reach in
 * time, keeps its cached copy and is retried the next night.
 * `?dryRun=1` lists what would be rebuilt without requesting or storing
 * anything. `?force=all` rebuilds every page; `?force=<slug>[,<slug>]`
 * rebuilds only those countries.
 */
async function handler(request: Request) {
  const params = new URL(request.url).searchParams;
  // The sitemap throws when the configured database fails, so a missing
  // country list becomes a failed run rather than a partial run.
  const targets = pageRefreshTargets(await sitemap());
  const run = await runPageRebuild({
    targets,
    origin: new URL(SITE_URL).origin,
    dryRun: params.get("dryRun") === "1",
    force: parsePageRebuildForce(params.get("force")),
    deps: {
      readCurrent: readCurrentPageFingerprints,
      readStored: readStoredPageFingerprints,
      store: storePageFingerprints,
      forget: forgetPageFingerprints,
      invalidate: (path) => revalidatePath(path),
      refresh: async (selected) =>
        refreshPages(selected, {
          regenerationToken: await readPageRegenerationToken(),
        }),
    },
  });
  return NextResponse.json(run.body, { status: run.status });
}

const cronHandler = withCronJob("operations.refresh-pages", handler);

export { cronHandler as GET, cronHandler as POST };
