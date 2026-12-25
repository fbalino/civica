/**
 * The closed words and labels of the disputes pages. Browser code imports
 * this module, so it must stay free of database and fact-registry imports.
 */

/** Three-letter age buckets, half-open. */
export type AgeBucket = "0-7d" | "7-30d" | "30-90d" | "90d+";

export type DisputeSortKey = "severity" | "age" | "oldest";

export type PublicDisputeStatusBucket = "open" | "resolved" | "auto_resolved";

export const PUBLIC_DISPUTE_STATUS_BUCKETS: PublicDisputeStatusBucket[] = [
  "open",
  "resolved",
  "auto_resolved",
];

export const PUBLIC_DISPUTE_STATUS_LABELS: Record<PublicDisputeStatusBucket, string> = {
  open: "Open",
  resolved: "Resolved",
  auto_resolved: "Auto-resolved",
};

export type SeverityBucket = "lo" | "mid" | "hi" | "xhi";

export const SEVERITY_BUCKETS: SeverityBucket[] = ["lo", "mid", "hi", "xhi"];

export const SEVERITY_BUCKET_LABELS: Record<SeverityBucket, string> = {
  lo: "Low",
  mid: "Mid",
  hi: "High",
  xhi: "Extreme",
};

/**
 * Bucket boundaries — half-open intervals.
 *   lo   < 0.5  (sub-threshold; usually stale)
 *   mid  0.5–1.5
 *   hi   1.5–3.0
 *   xhi  ≥ 3.0
 *
 * The `lo` bucket is below the resolver's strict-greater-than fire
 * threshold by design: stale disputes from prior thresholds land here.
 * The `mid` bucket straddles the threshold (0.5–1.5×) — fresh disputes
 * that are real but borderline.
 */
export const SEVERITY_BUCKET_RANGES: Record<
  SeverityBucket,
  { min: number; maxExclusive: number | null }
> = {
  lo: { min: 0, maxExclusive: 0.5 },
  mid: { min: 0.5, maxExclusive: 1.5 },
  hi: { min: 1.5, maxExclusive: 3.0 },
  xhi: { min: 3.0, maxExclusive: null },
};

export interface SeverityScore {
  /** Normalised severity (`|gap| / threshold`). `null` for non-numeric
   *  or for fact-keys that don't register a material-error threshold. */
  severity: number | null;
  /** Bucket — or `null` if severity is unavailable. */
  bucket: SeverityBucket | null;
  /** Absolute gap (`|a - b|`). `null` if either value is missing. */
  gap: number | null;
  /** The threshold the resolver used to fire — either `pp` or `pct`. */
  thresholdValue: number | null;
  /** "pp" for absolute percentage-point, "pct" for relative fraction. */
  thresholdKind: "pp" | "pct" | null;
}

/**
 * Pretty-print a severity for the queue UI badge.
 *   1.20 → "1.20× threshold"
 *   null → "—"
 */
export function formatSeverity(score: SeverityScore): string {
  if (score.severity == null) return "—";
  return `${score.severity.toFixed(2)}× threshold`;
}
