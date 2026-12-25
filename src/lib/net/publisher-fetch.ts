/**
 * The one way Civica calls a data publisher from a sync or import job.
 *
 * Every request identifies the site honestly, without a personal address, and
 * carries a deadline that also covers reading the body. A publisher that
 * stalls therefore becomes an ordinary recorded error for that source instead
 * of using up the whole job until the platform kills it.
 */

export const CIVICA_USER_AGENT = "CivicaAtlas/1.0 (+https://civicaatlas.org)";

/** Enough for the slowest statistics APIs; the sync routes run up to 300 s. */
export const PUBLISHER_TIMEOUT_MS = 90_000;

/** Bulk archives and national CSV files that take minutes on a slow link. */
export const PUBLISHER_BULK_TIMEOUT_MS = 180_000;

export interface PublisherRequestInit extends RequestInit {
  timeoutMs?: number;
}

export function fetchPublisher(
  input: string | URL | Request,
  init: PublisherRequestInit = {},
): Promise<Response> {
  const { timeoutMs = PUBLISHER_TIMEOUT_MS, ...request } = init;
  const headers = new Headers(request.headers);
  if (!headers.has("user-agent")) headers.set("user-agent", CIVICA_USER_AGENT);
  const deadline = AbortSignal.timeout(timeoutMs);
  return fetch(input, {
    ...request,
    headers,
    signal: request.signal
      ? AbortSignal.any([request.signal, deadline])
      : deadline,
  });
}
