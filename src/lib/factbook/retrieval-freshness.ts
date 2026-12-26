/**
 * Single policy for renewing `retrieved_at` on unchanged rows across
 * `country_facts` and officeholder `statements`.
 *
 * Trade-off:
 * - Country pages display per-country retrieval dates
 *   (`src/lib/db/queries-country-source-dates.ts`), and `page-fingerprints.ts`
 *   includes `retrieved_at`, so rewriting unchanged rows on every run
 *   invalidates every synced country's cached pages nightly.
 * - Live provenance coverage (`FACT_COVERAGE_STALE_AFTER_DAYS = 180` in
 *   `src/lib/provenance/fact-coverage.ts`) marks a live row stale 180 days
 *   after its `retrieved_at`.
 *
 * Renewing unchanged rows only when `storedRetrievedAt` is missing or older
 * than 30 days keeps live rows well inside the 180-day window while avoiding
 * redundant writes and nightly page invalidations on every unchanged run.
 */
export const RETRIEVAL_RENEWAL_DAYS = 30;
export const RETRIEVAL_RENEWAL_MS =
  RETRIEVAL_RENEWAL_DAYS * 24 * 60 * 60 * 1000;

const BARE_POSTGRES_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;

/**
 * Parse a `Date` or Postgres `timestamp without time zone` string as UTC
 * epoch milliseconds regardless of host local timezone.
 */
export function parseUtcTimestampMs(
  value: Date | string | null | undefined,
): number | null {
  if (value == null) return null;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = BARE_POSTGRES_TIMESTAMP.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

export function shouldRenewRetrievedAt(
  storedRetrievedAt: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  const storedMs = parseUtcTimestampMs(storedRetrievedAt);
  if (storedMs === null) return true;
  return now.getTime() - storedMs > RETRIEVAL_RENEWAL_MS;
}
