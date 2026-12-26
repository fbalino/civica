import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { assertExternalSyncSucceeded } from "@/lib/data/external-sync-outcome";

export interface FactbookSyncSummaryLike {
  finishedAt: string;
  durationMs: number;
  jurisdictionsInScope: number;
  totalWritten: number;
  countersByFactKey: Record<string, unknown>;
  errors: readonly unknown[];
}

export type FactbookSyncFn<TSummary extends FactbookSyncSummaryLike> = (
  database: typeof db,
  options: {
    dryRun: boolean;
    onProgress: (line: string) => void;
  },
) => Promise<TSummary>;

/**
 * Shared handler factory for the 17 statistical Factbook sync cron routes.
 * Preserves each route's `dryRun` toggle, progress error logging,
 * `assertExternalSyncSucceeded` check, and exact JSON response shape.
 */
export function createFactbookSyncHandler<
  TSummary extends FactbookSyncSummaryLike,
>(
  jobId: string,
  syncFn: FactbookSyncFn<TSummary>,
  options?: {
    step?: string;
    extraFields?: (summary: TSummary) => Record<string, unknown>;
  },
): (request: Request) => Promise<NextResponse> {
  const step = options?.step ?? `${jobId}.sync`;
  return async function handler(request: Request) {
    const startedAt = new Date().toISOString();
    const summary = await syncFn(db, {
      dryRun: new URL(request.url).searchParams.get("dryRun") === "1",
      onProgress: (line) => {
        if (line.startsWith("!")) console.error(line);
      },
    });
    assertExternalSyncSucceeded(jobId, summary);

    return NextResponse.json({
      ok: true,
      step,
      started: startedAt,
      finished: summary.finishedAt,
      durationSec: Math.round(summary.durationMs / 1000),
      jurisdictionsInScope: summary.jurisdictionsInScope,
      ...(options?.extraFields ? options.extraFields(summary) : {}),
      totalWritten: summary.totalWritten,
      perFact: summary.countersByFactKey,
      errorCount: summary.errors.length,
    });
  };
}
