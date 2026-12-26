import { NextResponse } from "next/server";
import { withCountryApiRoute } from "@/lib/api/country-route";
import { getInternationalProfile } from "@/lib/organizations/international-profile";
import { apiProblem } from "@/lib/api/problem-response";

/**
 * GET /api/countries/[slug]/international
 *
 * Accepts a jurisdiction slug or a 3-letter country code (`usa`, `fra`).
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return withCountryApiRoute(
    "api/countries/[slug]/international",
    req,
    params,
    async ({ slug }) => {
      const profile = getInternationalProfile(slug);
      return profile ? NextResponse.json(profile) : apiProblem("NOT_FOUND");
    },
    { resolveJurisdiction: false },
  );
}
