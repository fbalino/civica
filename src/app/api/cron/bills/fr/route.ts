import { withCronJob } from "@/lib/api/cron-job";
import { createBillsCronHandler } from "@/lib/api/cron-bills-factory";
import { fetchFRBillsForSync } from "@/lib/bills/sources/an-senat-fr";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const handler = createBillsCronHandler({
  jobId: "bills.fr",
  jurisdictionSlug: "france",
  iso2: "FR",
  fetchDrafts: ({ jurisdictionId, db }) =>
    fetchFRBillsForSync({ jurisdictionId, db, limit: 50 }),
});

const cronHandler = withCronJob("bills.fr", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
