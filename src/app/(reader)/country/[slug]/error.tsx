"use client";

/**
 * Country route-segment error boundary.
 *
 * Isolates failures within `/country/[slug]` and reports only closed
 * structural diagnostics (`subroute`, `hasServerDigest`, `errorClass`) to
 * `/api/observability/client-error` without leaking browser strings or stacks.
 */
import { useEffect } from "react";
import { ErrorPage } from "@/components/ErrorPage";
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
    <ErrorPage title="This country page did not load" digest={error.digest} onRetry={reset}>
      Something went wrong on our side. The country is in the atlas, so please try again in a moment.
    </ErrorPage>
  );
}
