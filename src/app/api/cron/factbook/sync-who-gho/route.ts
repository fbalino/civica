import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncWhoGho } from "@/lib/factbook/reconcile/sync-who-gho";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.who-gho", syncWhoGho, {
  extraFields: (summary) => ({
    disputes: summary.disputes,
  }),
});

const cronHandler = withCronJob("factbook.who-gho", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
