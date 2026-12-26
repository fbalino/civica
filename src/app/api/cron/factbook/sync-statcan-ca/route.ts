import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncStatCanCa } from "@/lib/factbook/reconcile/sync-statcan-ca";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler(
  "factbook.statcan-ca",
  syncStatCanCa,
  {
    extraFields: (summary) => ({
      disputes: summary.disputes,
    }),
  },
);

const cronHandler = withCronJob("factbook.statcan-ca", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
