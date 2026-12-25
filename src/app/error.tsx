"use client";

/**
 * PLT-026 — route-segment error boundary.
 *
 * An uncaught error in a server component (e.g. a database/query/service
 * failure) renders here with an HTTP 500 status — transient and NOT indexable,
 * unlike a 404. This is the boundary that stops a DB outage from turning every
 * country page into a cacheable, indexable "not found". A genuinely absent
 * entity still calls `notFound()` and renders the branded 404 instead.
 */
import { useEffect } from "react";
import { ErrorPage } from "@/components/ErrorPage";
import { reportClientBoundaryError } from "@/lib/platform/error-monitoring-client";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Never serialize an error message, stack, or digest from the browser.
    // The monitor retains only the route template and closed boundary code.
    reportClientBoundaryError("route_boundary");
  }, [error]);

  return (
    <ErrorPage title="This page did not load" digest={error.digest} onRetry={reset}>
      Something went wrong on our side. The page exists, so please try again in a moment.
    </ErrorPage>
  );
}
