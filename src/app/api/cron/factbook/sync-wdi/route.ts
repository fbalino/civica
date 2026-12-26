import { withCronJob } from "@/lib/api/cron-job";
import { createFactbookSyncHandler } from "@/lib/api/cron-factbook-factory";
import { syncWorldBankWdi } from "@/lib/factbook/reconcile/sync-wdi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createFactbookSyncHandler("factbook.wdi", syncWorldBankWdi);

const cronHandler = withCronJob("factbook.wdi", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
