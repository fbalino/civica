import { NextResponse } from "next/server";

import { withSafeJsonErrors } from "@/lib/api/problem-response";
import {
  checkHealthStatus,
  checkPublicHealthStatus,
  healthHttpStatus,
} from "@/lib/platform/health-status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public, no-store availability surface for the status page and independent
 * monitors. The response is intentionally component-level and content-free.
 *
 * One server shares each report for a few seconds, so a burst of probes does not
 * become a burst of database reads. Requests are limited by the platform
 * firewall: a limiter kept in the database would write a row for every probe.
 */
export async function GET() {
  return withSafeJsonErrors("api/health", async () => {
    const report = await checkPublicHealthStatus(() => checkHealthStatus());
    return NextResponse.json(report, { status: healthHttpStatus(report) });
  });
}
