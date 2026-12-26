import { withCronJob } from "@/lib/api/cron-job";
import { createBillsCronHandler } from "@/lib/api/cron-bills-factory";
import { fetchDEBillsForSync } from "@/lib/bills/sources/bundestag-dip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createBillsCronHandler({
  jobId: "bills.de",
  jurisdictionSlug: "germany",
  iso2: "DE",
  fetchDrafts: ({ jurisdictionId, db }) =>
    fetchDEBillsForSync({ jurisdictionId, db, limit: 100 }),
});

const cronHandler = withCronJob("bills.de", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
