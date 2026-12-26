import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncFaoFaostat } from "@/lib/factbook/reconcile/sync-fao-faostat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler(
  "factbook.fao-faostat",
  syncFaoFaostat,
  {
    extraFields: (summary) => ({
      vintageLabel: summary.vintageLabel,
      archiveBytes: summary.archiveBytes,
      disputes: summary.disputes,
    }),
  },
);

const cronHandler = withCronJob("factbook.fao-faostat", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
