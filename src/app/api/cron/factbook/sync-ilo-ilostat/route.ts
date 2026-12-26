import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncIloIlostat } from "@/lib/factbook/reconcile/sync-ilo-ilostat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler(
  "factbook.ilo-ilostat",
  syncIloIlostat,
  {
    extraFields: (summary) => ({
      vintageLabels: summary.vintageLabels,
      disputes: summary.disputes,
    }),
  },
);

const cronHandler = withCronJob("factbook.ilo-ilostat", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
