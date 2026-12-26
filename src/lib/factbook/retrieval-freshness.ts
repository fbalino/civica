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

export function shouldRenewRetrievedAt(
  storedRetrievedAt: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (storedRetrievedAt == null) return true;
  const storedMs =
    storedRetrievedAt instanceof Date
      ? storedRetrievedAt.getTime()
      : Date.parse(storedRetrievedAt);
  if (!Number.isFinite(storedMs)) return true;
  return now.getTime() - storedMs > RETRIEVAL_RENEWAL_MS;
}
