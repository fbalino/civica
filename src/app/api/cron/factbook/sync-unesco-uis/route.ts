import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncUnescoUis } from "@/lib/factbook/reconcile/sync-unesco-uis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler(
  "factbook.unesco-uis",
  syncUnescoUis,
  {
    extraFields: (summary) => ({
      vintageLabel: summary.vintageLabel,
      versionHandle: summary.versionHandle,
      disputes: summary.disputes,
    }),
  },
);

const cronHandler = withCronJob("factbook.unesco-uis", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
