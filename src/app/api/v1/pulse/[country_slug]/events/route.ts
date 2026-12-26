/**
 * Phase 5.6 — v2 event list for a single country.
 *
 * GET /api/v1/pulse/[country_slug]/events
 *
 * Returns published + queued pulse_events_v2 rows for the country,
 * each joined with its source attribution.
 */

import {
  apiResponse,
  apiError,
  corsOptions,
  withRateLimit,
  PULSE_METHODOLOGY_META,
  CORS_HEADERS,
} from "@/lib/api/helpers";
import { getPulseV2EventsForCountry } from "@/lib/db/queries-pulse-v2";
import { shapePulseEventsData } from "@/lib/api/contract/shapes";
import { parsePathContract } from "@/lib/api/request-contract";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ country_slug: string }> },
) {
  const rateLimited = await withRateLimit(request);
  if (rateLimited) return rateLimited;
  const path = await parsePathContract(params, "pulse-country-slug-params/v1", {
    errorHeaders: CORS_HEADERS,
  });
  if (!path.ok) return path.response;

  try {
    const { country_slug } = path.data;
    const data = await getPulseV2EventsForCountry(country_slug);

    if (!data) return apiError("Country not found", 404);

    return apiResponse({
      data: shapePulseEventsData(data),
      meta: { methodology: PULSE_METHODOLOGY_META },
    });
  } catch {
    console.error("[api/v1/pulse/[country_slug]/events] unhandled_route_failure");
    return apiError("Internal server error", 500);
  }
}

export async function OPTIONS() {
  return corsOptions();
}
