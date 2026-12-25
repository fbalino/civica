import { NextResponse } from "next/server";
import { enforceRequestRateLimit } from "@/lib/api/rate-limit-request";
import { getRequestRateLimitPolicy } from "@/lib/api/rate-limit-runtime-policy";
import { parsePathContract } from "@/lib/api/request-contract";
import { getInternationalProfile } from "@/lib/organizations/international-profile";
import { apiProblem, withSafeJsonErrors } from "@/lib/api/problem-response";

/**
 * GET /api/countries/[slug]/international
 *
 * Accepts a jurisdiction slug or a 3-letter country code (`usa`, `fra`).
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return withSafeJsonErrors("api/countries/[slug]/international", async () => {
    const limited = await enforceRequestRateLimit(
      req,
      getRequestRateLimitPolicy("public-dynamic-read"),
    );
    if (limited) return limited;

    const path = await parsePathContract(params, "jurisdiction-slug-params/v1");
    if (!path.ok) return path.response;
    const { slug } = path.data;
    const profile = getInternationalProfile(slug);
    return profile ? NextResponse.json(profile) : apiProblem("NOT_FOUND");
  });
}
