import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncIbgeBr } from "@/lib/factbook/reconcile/sync-ibge-br";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.ibge-br", syncIbgeBr, {
  extraFields: (summary) => ({
    vintageLabel: summary.vintageLabel,
    disputes: summary.disputes,
  }),
});

const cronHandler = withCronJob("factbook.ibge-br", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
