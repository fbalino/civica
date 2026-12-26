import { withCronJob } from "@/lib/api/cron-job";
import { createBillsCronHandler } from "@/lib/api/cron-bills-factory";
import { fetchUKBillsForSync } from "@/lib/bills/sources/uk-parliament";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createBillsCronHandler({
  jobId: "bills.uk",
  jurisdictionSlug: "united-kingdom",
  iso2: "GB",
  fetchDrafts: ({ jurisdictionId }) =>
    fetchUKBillsForSync({ jurisdictionId, limit: 100 }),
});

const cronHandler = withCronJob("bills.uk", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
