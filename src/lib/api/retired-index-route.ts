import { NextResponse } from "next/server";
import { CORS_HEADERS, corsOptions, withRateLimit } from "@/lib/api/helpers";
import {
  INDEX_DISPOSITION_SUCCESSOR_HREF,
  retiredIndexApiResponse,
  withIndexDispositionDeprecation,
} from "@/lib/api/deprecation";
import { cacheControlFor } from "@/lib/platform/cache-consistency";

/**
 * Shared terminal handler for all six retired `/api/v1/index/*` routes past the
 * 2026-07-31 composite sunset. Preserves rate limiting, CORS, `no-store`, and
 * RFC 8594 deprecation headers without carrying unreachable query code.
 */
export async function handleRetiredIndexGet(
  request: Request,
  rateLimit: (request: Request) => Promise<NextResponse | null> = withRateLimit,
): Promise<NextResponse> {
  const rateLimited = await rateLimit(request);
  if (rateLimited) return withIndexDispositionDeprecation(rateLimited);
  return (
    retiredIndexApiResponse() ??
    withIndexDispositionDeprecation(
      NextResponse.json(
        {
          error: "The public Civica Index composite API has been retired.",
          successor: INDEX_DISPOSITION_SUCCESSOR_HREF,
          disposition: "source_native_dashboard_only",
        },
        {
          status: 410,
          headers: {
            ...CORS_HEADERS,
            "Cache-Control": cacheControlFor("public-live"),
          },
        },
      ),
    )
  );
}

export async function handleRetiredIndexOptions(): Promise<NextResponse> {
  return withIndexDispositionDeprecation(corsOptions());
}
