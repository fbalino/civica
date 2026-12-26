import { NextResponse } from "next/server";
import { cronScheduleSlotFromRequest } from "@/lib/api/cron-job";
import { deriveVintageLabel } from "@/lib/factbook/reconcile/snapshot-vintage";
import { snapshotCompleteCandidateRelease } from "@/lib/factbook/reconcile/snapshot-candidate-release";

export function resolveSnapshotVintageIdentity(
  request: Request,
  now = new Date(),
):
  | { ok: true; cutDate: Date; vintageLabel: string }
  | { ok: false; error: string } {
  const url = new URL(request.url);
  const requestedLabel = url.searchParams.get("vintageLabel");
  const requestedCut = url.searchParams.get("cutAt");
  const manual = request.headers.has("idempotency-key");
  if (manual && (!requestedLabel || !requestedCut)) {
    return {
      ok: false,
      error:
        "Manual vintage deliveries require vintageLabel and cutAt together",
    };
  }
  if ((requestedLabel && !requestedCut) || (!requestedLabel && requestedCut)) {
    return {
      ok: false,
      error: "vintageLabel and cutAt must be supplied together",
    };
  }
  const cutDate = requestedCut ? new Date(requestedCut) : now;
  if (!Number.isFinite(cutDate.getTime())) {
    return { ok: false, error: "cutAt must be a valid ISO timestamp" };
  }
  return {
    ok: true,
    cutDate,
    vintageLabel: requestedLabel ?? deriveVintageLabel(cutDate, "v0.3-beta"),
  };
}

export async function handleSnapshotVintageCron(request: Request) {
  const startedAt = new Date().toISOString();
  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dryRun") === "1";

  const identity = resolveSnapshotVintageIdentity(
    request,
    url.searchParams.has("cutAt") || request.headers.has("idempotency-key")
      ? undefined
      : cronScheduleSlotFromRequest(request),
  );
  if (!identity.ok) {
    return NextResponse.json(
      { ok: false, step: "factbook.snapshot-vintage", error: identity.error },
      { status: 400 },
    );
  }
  const { cutDate, vintageLabel } = identity;
  const summary = await snapshotCompleteCandidateRelease({
    dryRun,
    vintageLabel,
    cutDate,
  });

  if (summary.winnerCount === 0 || summary.candidateCount === 0) {
    return NextResponse.json(
      {
        ok: false,
        outcome: "empty_result",
        step: "factbook.snapshot-vintage",
        dryRun,
        errorCount: 1,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    step: "factbook.snapshot-vintage",
    started: startedAt,
    finished: new Date().toISOString(),
    dryRun,
    vintageLabel: summary.vintageLabel,
    cutAt: summary.cutAt,
    candidateCount: summary.candidateCount,
    winnerCount: summary.winnerCount,
    candidateSetChecksum: summary.candidateSetChecksum,
    winnerSetChecksum: summary.winnerSetChecksum,
    unchanged: summary.unchanged,
  });
}
