import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncUndpHdi } from "@/lib/factbook/reconcile/sync-undp-hdi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.undp-hdi", syncUndpHdi, {
  extraFields: (summary) => ({
    csvCountryRows: summary.csvCountryRows,
    vintageLabel: summary.vintageLabel,
    disputes: summary.disputes,
  }),
});

const cronHandler = withCronJob("factbook.undp-hdi", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
