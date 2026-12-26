import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncInseeFr } from "@/lib/factbook/reconcile/sync-insee-fr";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.insee-fr", syncInseeFr, {
  extraFields: (summary) => ({
    vintageLabel: summary.vintageLabel,
    disputes: summary.disputes,
  }),
});

const cronHandler = withCronJob("factbook.insee-fr", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
