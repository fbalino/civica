/**
 * The canonical pre-DB shape every source adapter targets. Each adapter
 * (us-congress, uk-parliament, etc.) maps the source's payload to one or
 * more `BillIngest` rows; `upsertBills` then writes them to the `bills`
 * table.
 *
 * Field semantics:
 * - `externalId` is *source-side* and unique within a single source. The
 *   `(sourceId, externalId)` composite unique index in the schema makes
 *   re-syncs idempotent.
 * - `stage` is the 0-4 normalised value the BillsTab UI consumes. The
 *   `rawStatus` text is preserved verbatim for citation.
 * - `lastActionDate` is required because it drives the
 *   "10 most recent bills" query. If the source only exposes
 *   `updateDate`, fall back to that.
 * - `raw` keeps the full source payload so we can extract more fields
 *   later without re-syncing.
 */
export interface BillIngest {
  jurisdictionId: string;
  bodyId: string | null;
  sourceId: string;
  externalId: string;
  title: string;
  longTitle: string | null;
  summary: string | null;
  stage: number;
  rawStatus: string | null;
  introducedDate: string | null;
  lastActionDate: string;
  lastActionText: string | null;
  sponsorName: string | null;
  sponsorParty: string | null;
  url: string;
  textUrl: string | null;
  voteYes: number | null;
  voteNo: number | null;
  voteAbstain: number | null;
  raw: unknown;
}

/**
 * Pre-summarisation shape returned by source adapters. Adapters resolve
 * the jurisdiction + source IDs and stage; the caller then runs the
 * batch summariser to fill `summary`, then writes via `upsertBills`.
 */
export type BillIngestDraft = Omit<BillIngest, "summary"> & {
  summary?: string | null;
};

export type BillSourceEmptyReason =
  "upstream_returned_no_rows" | "no_bill_records_in_period";

export type BillSourceFailureCode =
  | "upstream_timeout"
  | "upstream_rate_limited"
  | "upstream_unavailable"
  | "upstream_network_error"
  | "source_configuration_missing"
  | "source_authentication_failed"
  | "source_endpoint_not_found"
  | "source_http_error"
  | "source_payload_invalid"
  | "source_schema_invalid"
  | "source_empty_unexpected"
  | "source_mapping_failed";

/**
 * Per-upstream evidence returned by adapters that aggregate more than one
 * publisher feed. An empty successful feed is different from a failed feed:
 * the former may be a legitimate quiet period, while the latter must make the
 * whole scheduled sync fail before any rows or freshness are written.
 */
export type BillSourceFetchOutcome =
  | {
      sourceId: string;
      status: "success";
      /** Structured rows returned by the publisher before bill mapping. */
      fetched: number;
      /** Canonical drafts retained for this source after mapping/deduplication. */
      mapped: number;
      /** Required when a successful source maps no drafts. */
      emptyReason?: BillSourceEmptyReason;
    }
  | {
      sourceId: string;
      status: "partial";
      /** Structured rows returned by the publisher before detail enrichment/mapping. */
      fetched: number;
      /** Canonical drafts retained for this source after detail enrichment/mapping. */
      mapped: number;
      /** Rows skipped because their detail could not be read or lacked a valid date; stored rows remain untouched. */
      detailFailures: number;
      code: BillSourceFailureCode;
      error: string;
    }
  | {
      sourceId: string;
      status: "failed";
      fetched: number;
      mapped: 0;
      code: BillSourceFailureCode;
      error: string;
    };

export interface BillFetchBatch {
  drafts: BillIngestDraft[];
  sourceOutcomes: BillSourceFetchOutcome[];
}

export type BillFetchResult = BillIngestDraft[] | BillFetchBatch;
