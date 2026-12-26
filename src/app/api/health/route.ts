import { NextResponse } from "next/server";

import { withSafeJsonErrors } from "@/lib/api/problem-response";
import {
  checkRequestRateLimit,
  rateLimitResponse,
} from "@/lib/api/rate-limit-request";
import { getRequestRateLimitPolicy } from "@/lib/api/rate-limit-runtime-policy";
import {
  checkHealthStatus,
  checkPublicHealthStatus,
  healthHttpStatus,
} from "@/lib/platform/health-status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEALTH_RATE_LIMIT_POLICY = getRequestRateLimitPolicy("health-probe");

/**
 * Public, no-store availability surface for the status page and independent
 * monitors. The response is intentionally component-level and content-free.
 *
 * A generous per-IP rate limit blocks floods without hiding a real database
 * outage: if the durable limiter store itself is unreachable, the request
 * falls through to the coalesced health probe so monitors still see the
 * structured 503 database-unavailable report.
 */
export async function GET(request: Request) {
  return withSafeJsonErrors("api/health", async () => {
    const rateLimit = await checkRequestRateLimit(
      request,
      HEALTH_RATE_LIMIT_POLICY,
    );
    if (rateLimit.status === "limited") {
      return rateLimitResponse(rateLimit, HEALTH_RATE_LIMIT_POLICY, {
        limitedMessage: "Too many health probe requests. Please wait a moment.",
      });
    }
    const report = await checkPublicHealthStatus(() => checkHealthStatus());
    return NextResponse.json(report, { status: healthHttpStatus(report) });
  });
}
