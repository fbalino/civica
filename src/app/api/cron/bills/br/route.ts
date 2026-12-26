import { withCronJob } from "@/lib/api/cron-job";
import { createBillsCronHandler } from "@/lib/api/cron-bills-factory";
import { fetchBRBillsForSync } from "@/lib/bills/sources/camara-senado-br";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createBillsCronHandler({
  jobId: "bills.br",
  jurisdictionSlug: "brazil",
  iso2: "BR",
  fetchDrafts: ({ jurisdictionId, db }) =>
    fetchBRBillsForSync({ jurisdictionId, db, limit: 50 }),
});

const cronHandler = withCronJob("bills.br", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
