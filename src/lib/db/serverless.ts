/**
 * PLT-023 — Neon HTTP transport contract for request-serving code.
 *
 * The driver issues one HTTP request per query or non-interactive batch. This
 * wrapper intentionally does not retry: after a transport failure the server
 * cannot know whether a write committed. Durable cron idempotency owns any
 * later replay; ordinary reads surface their failure to the caller.
 */

export const SERVERLESS_DB_OPERATION_CONTRACT_VERSION =
  "civica-serverless-db-http/v1" as const;
/** Longest wait for the response headers (the query running). */
export const SERVERLESS_DB_HTTP_TIMEOUT_MS = 10_000;
/** Longest wait for the response body once its headers have arrived. */
export const SERVERLESS_DB_HTTP_BODY_TIMEOUT_MS = 30_000;

export type ServerlessDbFetch = typeof fetch;

function assertTimeout(timeoutMs: number): void {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000) {
    throw new Error("Serverless database timeout must be a whole number from 1 through 60000 ms");
  }
}

/**
 * Give every Neon HTTP request fresh timeouts while preserving cancellation
 * supplied by the caller. `fetch` resolves at the headers and the driver then
 * parses the whole JSON body, so the body is read here, under its own limit,
 * instead of being left to hang. There is deliberately no retry loop here.
 */
export function createBoundedServerlessDbFetch(
  fetchImpl: ServerlessDbFetch = globalThis.fetch,
  timeoutMs = SERVERLESS_DB_HTTP_TIMEOUT_MS,
  bodyTimeoutMs = SERVERLESS_DB_HTTP_BODY_TIMEOUT_MS,
): ServerlessDbFetch {
  assertTimeout(timeoutMs);
  assertTimeout(bodyTimeoutMs);
  return async (input, init) => {
    const controller = new AbortController();
    const callerSignal = init?.signal;
    const abortForCaller = () => controller.abort(callerSignal?.reason);
    if (callerSignal?.aborted) abortForCaller();
    else callerSignal?.addEventListener("abort", abortForCaller, { once: true });

    const abortAfter = (ms: number, message: string) =>
      setTimeout(() => controller.abort(new Error(message)), ms);
    let timeout = abortAfter(timeoutMs, "Serverless database request timed out");
    try {
      const response = await fetchImpl(input, {
        ...init,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      timeout = abortAfter(
        bodyTimeoutMs,
        "Serverless database response body timed out",
      );
      const body = await response.arrayBuffer();
      return new Response(body.byteLength > 0 ? body : null, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    } finally {
      clearTimeout(timeout);
      callerSignal?.removeEventListener("abort", abortForCaller);
    }
  };
}
