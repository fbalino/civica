import { billsCronResponse } from "@/lib/bills/cron-response";
import { db } from "@/lib/db";
import { runBillsSync } from "@/lib/bills/sync";

type FetchDraftsResult = ReturnType<
  Parameters<typeof runBillsSync>[1]["fetchDrafts"]
>;

export interface BillsCronConfig {
  jobId: string;
  jurisdictionSlug: string;
  iso2: string;
  fetchDrafts: (context: {
    jurisdictionId: string;
    db: typeof db;
  }) => FetchDraftsResult;
}

/**
 * Shared handler factory for the 6 legislative bills sync cron routes.
 */
export function createBillsCronHandler(config: BillsCronConfig) {
  return async function handler(request: Request) {
    return billsCronResponse(config.jobId, () =>
      runBillsSync(db, {
        dryRun: new URL(request.url).searchParams.get("dryRun") === "1",
        jurisdictionSlug: config.jurisdictionSlug,
        iso2: config.iso2,
        fetchDrafts: ({ jurisdictionId }) =>
          config.fetchDrafts({ jurisdictionId, db }),
      }),
    );
  };
}
