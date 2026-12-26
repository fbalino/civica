import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncOecdStat } from "@/lib/factbook/reconcile/sync-oecd-stat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.oecd-stat", syncOecdStat, {
  extraFields: (summary) => ({
    vintageLabel: summary.vintageLabel,
    disputes: summary.disputes,
  }),
});

const cronHandler = withCronJob("factbook.oecd-stat", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
