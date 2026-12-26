import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncWtoStats } from "@/lib/factbook/reconcile/sync-wto-stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.wto-stats", syncWtoStats, {
  extraFields: (summary) => ({
    vintageLabel: summary.vintageLabel,
    archiveBytes: summary.archiveBytes,
    legacyMigration: summary.legacyMigration,
    disputes: summary.disputes,
  }),
});

const cronHandler = withCronJob("factbook.wto-stats", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
