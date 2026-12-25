/**
 * How the bills, factbook, constitution and Conditions jobs call a data
 * publisher. The Index ingest (`src/lib/ci/`) and Pulse keep clients of their
 * own.
 *
 * Every request identifies the site honestly, without a personal address, and
 * carries a deadline that also covers reading the body. A job that asks for
 * many things would still add those deadlines up past the platform's limit
 * and be killed with its errors unrecorded, so a cron run also shares one
 * cutoff (`runWithinPlatformLimit`): once it passes, every further request
 * fails at once and the job has time left to record what went wrong.
 */
import { AsyncLocalStorage } from "node:async_hooks";

export const CIVICA_USER_AGENT = "CivicaAtlas/1.0 (+https://civicaatlas.org)";

/** Enough for the slowest statistics APIs. */
export const PUBLISHER_TIMEOUT_MS = 90_000;

/** Bulk archives and national CSV files that take minutes on a slow link. */
export const PUBLISHER_BULK_TIMEOUT_MS = 180_000;

/** Kept back from publishers for the writes and dispute checks that follow. */
const AFTER_REQUESTS_MS = 60_000;

/** Kept back from those for the job's own outcome records. */
const AFTER_WORK_MS = 20_000;

const platformLimit = new AsyncLocalStorage<number>();

/** Run a job that the platform will kill at `limitAtMs` (epoch milliseconds). */
export function runWithinPlatformLimit<T>(limitAtMs: number, job: () => T): T {
  return platformLimit.run(limitAtMs, job);
}

function limitAtMs(): number {
  return platformLimit.getStore() ?? Number.POSITIVE_INFINITY;
}

/** When this run stops asking publishers; `Infinity` outside a limited run. */
export function publisherCutoffAtMs(): number {
  return limitAtMs() - AFTER_REQUESTS_MS;
}

/** When this run must stop its follow-up work and report; or `Infinity`. */
export function followUpCutoffAtMs(): number {
  return limitAtMs() - AFTER_WORK_MS;
}

/** Aborts after `timeoutMs`, or at the run's cutoff if that comes first. */
export function publisherSignal(timeoutMs: number): AbortSignal {
  const leftMs = publisherCutoffAtMs() - Date.now();
  if (leftMs <= 0) {
    return AbortSignal.abort(
      new DOMException(
        "This run has no time left for publisher requests (timeout)",
        "TimeoutError",
      ),
    );
  }
  return AbortSignal.timeout(Math.min(timeoutMs, leftMs));
}

/** A politeness or retry pause that never outlasts the run's cutoff. */
export function publisherPause(ms: number): Promise<void> {
  const waitMs = Math.max(0, Math.min(ms, publisherCutoffAtMs() - Date.now()));
  return new Promise((resolve) => setTimeout(resolve, waitMs));
}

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
  const deadline = publisherSignal(timeoutMs);
  return fetch(input, {
    ...request,
    headers,
    signal: request.signal
      ? AbortSignal.any([request.signal, deadline])
      : deadline,
  });
}
