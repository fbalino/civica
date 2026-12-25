import { withCronJob } from "@/lib/api/cron-job";
import { billsCronResponse } from "@/lib/bills/cron-response";
import { db } from "@/lib/db";
import { runBillsSync } from "@/lib/bills/sync";
import { fetchDEBillsForSync } from "@/lib/bills/sources/bundestag-dip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function handler(request: Request) {
  return billsCronResponse("bills.de", () =>
    runBillsSync(db, {
      dryRun: new URL(request.url).searchParams.get("dryRun") === "1",
      jurisdictionSlug: "germany",
      iso2: "DE",
      fetchDrafts: ({ jurisdictionId }) =>
        fetchDEBillsForSync({ jurisdictionId, db, limit: 100 }),
    }),
  );
}

const cronHandler = withCronJob("bills.de", handler, {
  maxDurationSeconds: maxDuration,
});

export { cronHandler as GET, cronHandler as POST };
