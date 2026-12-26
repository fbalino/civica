import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncImfWeo } from "@/lib/factbook/reconcile/sync-imf-weo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.imf-weo", syncImfWeo, {
  extraFields: (summary) => ({
    vintageLabel: summary.vintageLabel,
    disputes: summary.disputes,
  }),
});

const cronHandler = withCronJob("factbook.imf-weo", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
