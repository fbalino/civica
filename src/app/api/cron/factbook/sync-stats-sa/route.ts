import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncStatsSa } from "@/lib/factbook/reconcile/sync-stats-sa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.stats-sa", syncStatsSa, {
  extraFields: (summary) => ({
    vintageLabel: summary.vintageLabel,
    sourceRowInserted: summary.sourceRowInserted,
    disputes: summary.disputes,
  }),
});

const cronHandler = withCronJob("factbook.stats-sa", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
