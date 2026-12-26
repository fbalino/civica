import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncUsCensus } from "@/lib/factbook/reconcile/sync-us-census";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.us-census", syncUsCensus, {
  extraFields: (summary) => ({
    disputes: summary.disputes,
  }),
});

const cronHandler = withCronJob("factbook.us-census", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
