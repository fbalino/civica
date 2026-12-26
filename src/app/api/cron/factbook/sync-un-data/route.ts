import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncUnData } from "@/lib/factbook/reconcile/sync-un-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.un-data", syncUnData, {
  extraFields: (summary) => ({
    vintageLabel: summary.vintageLabel,
  }),
});

const cronHandler = withCronJob("factbook.un-data", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
