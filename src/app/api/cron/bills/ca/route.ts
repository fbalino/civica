import { withCronJob } from "@/lib/api/cron-job";
import { createBillsCronHandler } from "@/lib/api/cron-bills-factory";
import { fetchCABillsForSync } from "@/lib/bills/sources/legisinfo-ca";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createBillsCronHandler({
  jobId: "bills.ca",
  jurisdictionSlug: "canada",
  iso2: "CA",
  fetchDrafts: ({ jurisdictionId, db }) =>
    fetchCABillsForSync({ jurisdictionId, db, limit: 100 }),
});

const cronHandler = withCronJob("bills.ca", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
