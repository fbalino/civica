import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncOnsUk } from "@/lib/factbook/reconcile/sync-ons-uk";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.ons-uk", syncOnsUk, {
  extraFields: (summary) => ({
    vintageLabel: summary.vintageLabel,
    sourceRowInserted: summary.sourceRowInserted,
    disputes: summary.disputes,
  }),
});

const cronHandler = withCronJob("factbook.ons-uk", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
