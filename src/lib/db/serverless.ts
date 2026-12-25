/**
 * PLT-023 — Neon HTTP transport contract for request-serving code.
 *
 * The driver issues one HTTP request per query or non-interactive batch. The
 * transport does three things to each one:
 *
 * 1. It waits for one of the few places this server process has at the
 *    database. The pooler opens up to 64 Postgres processes for whatever
 *    arrives at once, more than a small compute has the memory to start.
 * 2. It gives the request that is sent a bounded time to answer.
 * 3. It sends a request again only when the pooler refused it before any
 *    statement ran (`isRefusedBeforeStatement`). Every other failure, a
 *    timeout above all, reaches the caller after one attempt: the server
 *    cannot tell whether a write committed. Durable cron idempotency owns any
 *    later replay.
 */

export const SERVERLESS_DB_OPERATION_CONTRACT_VERSION =
  "civica-serverless-db-http/v2" as const;
/** Requests one server process has at the database at the same time. */
export const SERVERLESS_DB_MAX_CONCURRENT_REQUESTS = 4;
/** Longest wait for a place. A request that gives up here was never sent. */
export const SERVERLESS_DB_QUEUE_TIMEOUT_MS = 20_000;
/**
 * How long after its first refusal a request may be sent again. PgBouncer
 * tries a failed login again only after 15 seconds (`server_login_retry`) and
 * refuses everyone until then, so a shorter time would not outlast one.
 */
export const SERVERLESS_DB_REFUSAL_BUDGET_MS = 25_000;
const FIRST_REFUSAL_WAIT_MS = 500;
const LONGEST_REFUSAL_WAIT_MS = 3_000;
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
 * instead of being left to hang. This function sends one request, once.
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

/** The places one process has at the database, given out in order of arrival. */
export interface RequestSlots {
  /** Resolves with the function that gives the place back. */
  take(options: { timeoutMs: number; signal?: AbortSignal | null }): Promise<() => void>;
}

export function createRequestSlots(places: number): RequestSlots {
  if (!Number.isSafeInteger(places) || places < 1) {
    throw new Error("A server process needs at least one place at the database");
  }
  let free = places;
  const waiting: Array<() => void> = [];

  const giveBackOnce = () => {
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      const next = waiting[0];
      if (next) next();
      else free += 1;
    };
  };

  return {
    take: ({ timeoutMs, signal }) =>
      new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(signal.reason);
        if (free > 0) {
          free -= 1;
          return resolve(giveBackOnce());
        }
        const leave = () => {
          const place = waiting.indexOf(enter);
          if (place >= 0) waiting.splice(place, 1);
          clearTimeout(timeout);
          signal?.removeEventListener("abort", abort);
        };
        const enter = () => {
          leave();
          resolve(giveBackOnce());
        };
        const abort = () => {
          leave();
          reject(signal?.reason);
        };
        const timeout = setTimeout(() => {
          leave();
          reject(new Error("Serverless database request waited too long to be sent"));
        }, timeoutMs);
        signal?.addEventListener("abort", abort, { once: true });
        waiting.push(enter);
      }),
  };
}

/**
 * True only for PgBouncer's "server login has been failing" refusal. It sends
 * that to a client it has not yet given a server connection
 * (`check_fast_fail` in its objects.c), so no part of the request, or of its
 * transaction, has reached Postgres. The same code covers connections lost
 * during a statement, and "out of memory" is also what a running statement
 * reports, so neither one is proof.
 */
export function isRefusedBeforeStatement(status: number, body: string): boolean {
  if (status < 400) return false;
  let error: unknown;
  try {
    error = JSON.parse(body);
  } catch {
    return false;
  }
  if (typeof error !== "object" || error === null) return false;
  const { code, severity, message } = error as Record<string, unknown>;
  return (
    code === "08P01" &&
    severity === "FATAL" &&
    typeof message === "string" &&
    message.startsWith("server login has been failing, cached error: ") &&
    message.endsWith(" (server_login_retry)")
  );
}

/** Half of a doubling wait is fixed and half is random, so refused requests do not return together. */
function refusalWaitMs(refusals: number, random: () => number): number {
  const wait = Math.min(FIRST_REFUSAL_WAIT_MS * 2 ** (refusals - 1), LONGEST_REFUSAL_WAIT_MS);
  return wait / 2 + (wait / 2) * random();
}

function pause(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const abort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

export interface ServerlessDbTransportOptions {
  /** Sends one request, with its own timeouts. */
  send?: ServerlessDbFetch;
  slots?: RequestSlots;
  queueTimeoutMs?: number;
  refusalBudgetMs?: number;
  now?: () => number;
  wait?: typeof pause;
  random?: () => number;
}

/** The transport of every serverless Neon client: a place, a time limit, and a second try for a refusal. */
export function createServerlessDbTransport({
  send = createBoundedServerlessDbFetch(),
  slots = processRequestSlots(),
  queueTimeoutMs = SERVERLESS_DB_QUEUE_TIMEOUT_MS,
  refusalBudgetMs = SERVERLESS_DB_REFUSAL_BUDGET_MS,
  now = Date.now,
  wait = pause,
  random = Math.random,
}: ServerlessDbTransportOptions = {}): ServerlessDbFetch {
  const sendInPlace: ServerlessDbFetch = async (input, init) => {
    const giveBack = await slots.take({ timeoutMs: queueTimeoutMs, signal: init?.signal });
    try {
      return await send(input, init);
    } finally {
      giveBack();
    }
  };

  return async (input, init) => {
    let retryUntil: number | null = null;
    for (let refusals = 1; ; refusals += 1) {
      const response = await sendInPlace(input, init);
      if (response.ok || !isRefusedBeforeStatement(response.status, await response.clone().text())) {
        return response;
      }
      retryUntil ??= now() + refusalBudgetMs;
      const left = retryUntil - now();
      if (left <= 0) return response;
      // The place is free while this request waits: others need not wait for it.
      await wait(Math.min(refusalWaitMs(refusals, random), left), init?.signal);
    }
  };
}

const PROCESS_SLOTS = Symbol.for("civica.serverless-db.slots");

/** One set of places for the process, also when a bundler loads this module twice. */
export function processRequestSlots(): RequestSlots {
  const holder = globalThis as { [PROCESS_SLOTS]?: RequestSlots };
  return (holder[PROCESS_SLOTS] ??= createRequestSlots(SERVERLESS_DB_MAX_CONCURRENT_REQUESTS));
}
