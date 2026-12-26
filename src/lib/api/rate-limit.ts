import { sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";

export type DurableRateLimitOptions = {
  scope: string;
  /**
   * A lowercase, 64-character hexadecimal digest. Callers must derive this
   * from the trusted request identity before invoking the shared limiter;
   * raw IP addresses must never cross the durable-store boundary.
   */
  subjectHash: string;
  limit: number;
  windowMs: number;
};

export type DurableRateLimitResult =
  | {
      status: "allowed";
      allowed: true;
      remaining: number;
      retryAfterMs: 0;
    }
  | {
      status: "limited";
      allowed: false;
      remaining: 0;
      retryAfterMs: number;
    }
  | {
      status: "store_unavailable";
      allowed: false;
      remaining: 0;
      retryAfterMs: null;
    };

export type DurableRateLimitIncrementResult = {
  count: number;
  retryAfterMs: number;
};

export type DurableRateLimitPairIncrementResult = {
  first: DurableRateLimitIncrementResult;
  /** Null when `first` exceeded its limit so the second bucket was not incremented. */
  second: DurableRateLimitIncrementResult | null;
};

export interface DurableRateLimitStore {
  increment(
    input: DurableRateLimitOptions,
  ): Promise<DurableRateLimitIncrementResult>;
  incrementPair?(
    first: DurableRateLimitOptions,
    second: DurableRateLimitOptions,
  ): Promise<DurableRateLimitPairIncrementResult>;
}

export interface DurableRateLimitDependencies {
  /** Stable test seam; production uses the shared Neon PostgreSQL store. */
  store?: DurableRateLimitStore;
}

// ── Durable (cross-instance) fixed-window limiter ──────────────────────────
//
// Production protection uses the existing `rate_limits` PostgreSQL table and one atomic
// INSERT … ON CONFLICT DO UPDATE … RETURNING statement. PostgreSQL chooses
// the fixed window from its own clock, so separate serverless instances with
// skewed application clocks still contend on the same row.

const OPAQUE_SUBJECT_PATTERN = /^[a-f0-9]{64}$/;
const SCOPE_PATTERN = /^[a-z][a-z0-9-]{0,63}$/;
const MAX_POSTGRES_COUNTER = 2_147_483_646;
const MAX_DURABLE_WINDOW_MS = 365 * 24 * 60 * 60 * 1000;

export type DurableRateLimitSqlExecutor = (query: SQL) => Promise<unknown>;

function assertDurableRateLimitOptions(options: DurableRateLimitOptions): void {
  if (!SCOPE_PATTERN.test(options.scope)) {
    throw new TypeError(
      "Durable rate-limit scope must start with a lowercase letter and contain only lowercase letters, digits, or hyphens (64 characters maximum).",
    );
  }
  if (!OPAQUE_SUBJECT_PATTERN.test(options.subjectHash)) {
    throw new TypeError(
      "Durable rate-limit subjectHash must be a lowercase 64-character hexadecimal digest; raw request identifiers are forbidden.",
    );
  }
  if (
    !Number.isInteger(options.limit) ||
    options.limit < 1 ||
    options.limit > MAX_POSTGRES_COUNTER
  ) {
    throw new TypeError(
      `Durable rate-limit limit must be an integer from 1 through ${MAX_POSTGRES_COUNTER}.`,
    );
  }
  if (
    !Number.isSafeInteger(options.windowMs) ||
    options.windowMs < 1 ||
    options.windowMs > MAX_DURABLE_WINDOW_MS
  ) {
    throw new TypeError(
      `Durable rate-limit windowMs must be an integer from 1 through ${MAX_DURABLE_WINDOW_MS}.`,
    );
  }
}

function rowsFromResult(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  const rows = (result as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
}

function finiteInteger(value: unknown, label: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`Durable rate-limit store returned an invalid ${label}.`);
  }
  return parsed;
}

function incrementStatement({
  scope,
  subjectHash,
  limit,
  windowMs,
}: DurableRateLimitOptions): SQL {
  return sql`
    WITH clock AS (
      SELECT
        floor(extract(epoch FROM statement_timestamp()) * 1000)::bigint
          AS observed_at_ms
    ), bucket AS (
      SELECT
        (observed_at_ms / ${windowMs}::bigint) * ${windowMs}::bigint
          AS window_start_ms
      FROM clock
    ), incremented AS (
      INSERT INTO rate_limits AS current_bucket (key, count, expires_at)
      SELECT
        ${scope} || ':' || ${subjectHash} || ':' || window_start_ms::text,
        1,
        to_timestamp(
          (window_start_ms + ${windowMs}::bigint)::double precision / 1000.0
        )
      FROM bucket
      ON CONFLICT (key) DO UPDATE SET
        count = LEAST(
          current_bucket.count::bigint + 1,
          ${limit}::bigint + 1
        )::integer
      RETURNING count, expires_at
    )
    SELECT
      incremented.count,
      greatest(
        0,
        ceil(extract(epoch FROM (incremented.expires_at - clock_timestamp())) * 1000)
      )::bigint AS retry_after_ms
    FROM incremented
  `;
}

/**
 * Atomically check and increment two ordered budgets in one PostgreSQL
 * statement. The second bucket is incremented ONLY when the first bucket is
 * still within its limit, so a request refused by the first budget never burns
 * the second counter.
 */
function incrementPairStatement(
  first: DurableRateLimitOptions,
  second: DurableRateLimitOptions,
): SQL {
  return sql`
    WITH clock AS (
      SELECT
        floor(extract(epoch FROM statement_timestamp()) * 1000)::bigint
          AS observed_at_ms
    ), first_bucket AS (
      SELECT
        (observed_at_ms / ${first.windowMs}::bigint) * ${first.windowMs}::bigint
          AS window_start_ms
      FROM clock
    ), second_bucket AS (
      SELECT
        (observed_at_ms / ${second.windowMs}::bigint) * ${second.windowMs}::bigint
          AS window_start_ms
      FROM clock
    ), first_inc AS (
      INSERT INTO rate_limits AS current_bucket (key, count, expires_at)
      SELECT
        ${first.scope} || ':' || ${first.subjectHash} || ':' || window_start_ms::text,
        1,
        to_timestamp(
          (window_start_ms + ${first.windowMs}::bigint)::double precision / 1000.0
        )
      FROM first_bucket
      ON CONFLICT (key) DO UPDATE SET
        count = LEAST(
          current_bucket.count::bigint + 1,
          ${first.limit}::bigint + 1
        )::integer
      RETURNING count, expires_at
    ), second_inc AS (
      INSERT INTO rate_limits AS current_bucket (key, count, expires_at)
      SELECT
        ${second.scope} || ':' || ${second.subjectHash} || ':' || second_bucket.window_start_ms::text,
        1,
        to_timestamp(
          (second_bucket.window_start_ms + ${second.windowMs}::bigint)::double precision / 1000.0
        )
      FROM second_bucket
      CROSS JOIN first_inc
      WHERE first_inc.count <= ${first.limit}
      ON CONFLICT (key) DO UPDATE SET
        count = LEAST(
          current_bucket.count::bigint + 1,
          ${second.limit}::bigint + 1
        )::integer
      RETURNING count, expires_at
    )
    SELECT
      first_inc.count AS first_count,
      greatest(
        0,
        ceil(extract(epoch FROM (first_inc.expires_at - clock_timestamp())) * 1000)
      )::bigint AS first_retry_after_ms,
      second_inc.count AS second_count,
      greatest(
        0,
        ceil(extract(epoch FROM (second_inc.expires_at - clock_timestamp())) * 1000)
      )::bigint AS second_retry_after_ms
    FROM first_inc
    LEFT JOIN second_inc ON true
  `;
}

/**
 * Remove expired fixed-window rows outside the request path (invoked by the
 * shared cron boundary's prune hook). Expired rows never affect correctness
 * because bucket keys include `window_start_ms`.
 */
export async function pruneExpiredRateLimits(
  execute: DurableRateLimitSqlExecutor = (query) => db.execute(query),
): Promise<number> {
  const result = await execute(sql`
    WITH deleted AS (
      DELETE FROM rate_limits
      WHERE expires_at <= statement_timestamp()
      RETURNING 1
    )
    SELECT count(*)::integer AS deleted_count FROM deleted
  `);
  const row = rowsFromResult(result)[0];
  return row ? finiteInteger(row.deleted_count, "deleted_count") : 0;
}

/**
 * Build the durable store around a SQL executor. Production passes the shared
 * Neon/Drizzle executor; PostgreSQL-compatible tests can pass an independent
 * executor while exercising this exact statement.
 */
export function createPostgresDurableRateLimitStore(
  execute: DurableRateLimitSqlExecutor,
): DurableRateLimitStore {
  return {
    async increment(options) {
      // Validate again at the storage boundary so direct store use can never
      // persist a raw request identifier either.
      assertDurableRateLimitOptions(options);
      const result = await execute(incrementStatement(options));
      const row = rowsFromResult(result)[0];
      if (!row) {
        throw new Error(
          "Durable rate-limit increment returned no PostgreSQL row.",
        );
      }
      const count = finiteInteger(row.count, "count");
      const retryAfterMs = finiteInteger(row.retry_after_ms, "retry interval");
      if (count < 1 || count > options.limit + 1) {
        throw new Error(
          "Durable rate-limit count violated the bounded counter contract.",
        );
      }
      return { count, retryAfterMs };
    },
    async incrementPair(first, second) {
      assertDurableRateLimitOptions(first);
      assertDurableRateLimitOptions(second);
      const result = await execute(incrementPairStatement(first, second));
      const row = rowsFromResult(result)[0];
      if (!row) {
        throw new Error(
          "Durable rate-limit pair increment returned no PostgreSQL row.",
        );
      }
      const firstCount = finiteInteger(row.first_count, "first_count");
      const firstRetryAfterMs = finiteInteger(
        row.first_retry_after_ms,
        "first_retry_after_ms",
      );
      if (firstCount < 1 || firstCount > first.limit + 1) {
        throw new Error(
          "Durable rate-limit first count violated the bounded counter contract.",
        );
      }
      if (firstCount > first.limit) {
        return {
          first: { count: firstCount, retryAfterMs: firstRetryAfterMs },
          second: null,
        };
      }
      const secondCount = finiteInteger(row.second_count, "second_count");
      const secondRetryAfterMs = finiteInteger(
        row.second_retry_after_ms,
        "second_retry_after_ms",
      );
      if (secondCount < 1 || secondCount > second.limit + 1) {
        throw new Error(
          "Durable rate-limit second count violated the bounded counter contract.",
        );
      }
      return {
        first: { count: firstCount, retryAfterMs: firstRetryAfterMs },
        second: { count: secondCount, retryAfterMs: secondRetryAfterMs },
      };
    },
  };
}

const postgresDurableRateLimitStore = createPostgresDurableRateLimitStore(
  (query) => db.execute(query),
);

export async function checkDurableRateLimit(
  options: DurableRateLimitOptions,
  dependencies: DurableRateLimitDependencies = {},
): Promise<DurableRateLimitResult> {
  assertDurableRateLimitOptions(options);
  const store = dependencies.store ?? postgresDurableRateLimitStore;

  let incremented: DurableRateLimitIncrementResult;
  try {
    incremented = await store.increment(options);
    if (
      !Number.isSafeInteger(incremented.count) ||
      incremented.count < 1 ||
      incremented.count > options.limit + 1 ||
      !Number.isSafeInteger(incremented.retryAfterMs) ||
      incremented.retryAfterMs < 0
    ) {
      throw new Error("Durable rate-limit store result is invalid.");
    }
  } catch {
    return {
      status: "store_unavailable",
      allowed: false,
      remaining: 0,
      retryAfterMs: null,
    };
  }

  if (incremented.count > options.limit) {
    return {
      status: "limited",
      allowed: false,
      remaining: 0,
      retryAfterMs: incremented.retryAfterMs,
    };
  }

  return {
    status: "allowed",
    allowed: true,
    remaining: options.limit - incremented.count,
    retryAfterMs: 0,
  };
}

function classifyIncrement(
  incremented: DurableRateLimitIncrementResult,
  limit: number,
): DurableRateLimitResult {
  if (
    !Number.isSafeInteger(incremented.count) ||
    incremented.count < 1 ||
    incremented.count > limit + 1 ||
    !Number.isSafeInteger(incremented.retryAfterMs) ||
    incremented.retryAfterMs < 0
  ) {
    return {
      status: "store_unavailable",
      allowed: false,
      remaining: 0,
      retryAfterMs: null,
    };
  }
  if (incremented.count > limit) {
    return {
      status: "limited",
      allowed: false,
      remaining: 0,
      retryAfterMs: incremented.retryAfterMs,
    };
  }
  return {
    status: "allowed",
    allowed: true,
    remaining: limit - incremented.count,
    retryAfterMs: 0,
  };
}

/**
 * Evaluate two ordered budgets in one store round-trip. If `first` refuses,
 * `second` is not incremented and returns `null`.
 */
export async function checkDurableRateLimitPair(
  first: DurableRateLimitOptions,
  second: DurableRateLimitOptions,
  dependencies: DurableRateLimitDependencies = {},
): Promise<{
  first: DurableRateLimitResult;
  second: DurableRateLimitResult | null;
}> {
  assertDurableRateLimitOptions(first);
  assertDurableRateLimitOptions(second);
  const store = dependencies.store ?? postgresDurableRateLimitStore;

  try {
    if (store.incrementPair) {
      const pair = await store.incrementPair(first, second);
      const firstResult = classifyIncrement(pair.first, first.limit);
      if (firstResult.status !== "allowed") {
        return { first: firstResult, second: null };
      }
      if (!pair.second) {
        return {
          first: firstResult,
          second: {
            status: "store_unavailable",
            allowed: false,
            remaining: 0,
            retryAfterMs: null,
          },
        };
      }
      return {
        first: firstResult,
        second: classifyIncrement(pair.second, second.limit),
      };
    }

    const firstResult = await checkDurableRateLimit(first, { store });
    if (firstResult.status !== "allowed") {
      return { first: firstResult, second: null };
    }
    const secondResult = await checkDurableRateLimit(second, { store });
    return { first: firstResult, second: secondResult };
  } catch {
    return {
      first: {
        status: "store_unavailable",
        allowed: false,
        remaining: 0,
        retryAfterMs: null,
      },
      second: null,
    };
  }
}
