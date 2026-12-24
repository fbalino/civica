"use client";

/**
 * Country route-segment error boundary.
 *
 * Isolates failures within `/country/[slug]` and reports only closed
 * structural diagnostics (`subroute`, `hasServerDigest`, `errorClass`) to
 * `/api/observability/client-error` without leaking browser strings or stacks.
 */
import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/editorial/Button";
import {
  reportClientBoundaryError,
  type ClientBoundaryErrorClass,
  type ClientBoundarySubroute,
} from "@/lib/platform/error-monitoring-client";

function classifyCountrySubroute(pathname: string): ClientBoundarySubroute {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "country") return "other";
  const tab = parts[2];
  if (!tab) return "overview";
  if (tab === "data" || tab === "constitution" || tab === "timeline") {
    return tab;
  }
  return "other";
}

function classifyClientErrorClass(
  error: Error & { digest?: string },
): ClientBoundaryErrorClass {
  const message = typeof error?.message === "string" ? error.message : "";
  const name = typeof error?.name === "string" ? error.name : "";
  if (name === "NotFoundError" || /removeChild/i.test(message)) {
    return "not_found_dom";
  }
  if (/hydrat/i.test(message)) {
    return "hydration";
  }
  if (name === "ChunkLoadError" || /Loading chunk/i.test(message)) {
    return "chunk_load";
  }
  if (error instanceof TypeError || name === "TypeError") {
    return "type_error";
  }
  return "other";
}

export default function CountryError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    const subroute =
      typeof window !== "undefined"
        ? classifyCountrySubroute(window.location.pathname)
        : "other";
    reportClientBoundaryError("route_boundary", {
      subroute,
      hasServerDigest: Boolean(error?.digest),
      errorClass: classifyClientErrorClass(error),
    });
  }, [error]);

  return (
    <div className="editorial-page">
      <section className="editorial-section" aria-labelledby="country-error-title">
        <span className="editorial-eyebrow">Temporary problem</span>
        <h1 id="country-error-title" className="page-heading">
          This country profile didn&rsquo;t load.
        </h1>
        <p>
          Something went wrong while rendering this profile — this is a
          temporary error, not a missing country record. Please try again in a
          moment.
          {error.digest ? <> Reference <code>{error.digest}</code>.</> : null}
        </p>
        <div className="editorial-footer-nav">
          <Button onClick={() => reset()}>Try again</Button>
          <Link href="/">Return home</Link>
        </div>
      </section>
    </div>
  );
}
