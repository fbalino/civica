import { withCronJob } from "@/lib/api/cron-job";
import { createBillsCronHandler } from "@/lib/api/cron-bills-factory";
import { fetchUSBillsForSync } from "@/lib/bills/sources/us-congress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createBillsCronHandler({
  jobId: "bills.us",
  jurisdictionSlug: "united-states",
  iso2: "US",
  fetchDrafts: ({ jurisdictionId }) =>
    fetchUSBillsForSync({ jurisdictionId, limit: 100 }),
});

const cronHandler = withCronJob("bills.us", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
