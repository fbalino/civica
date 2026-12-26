import { fetchPublisher } from "@/lib/net/publisher-fetch";
import type {
  BillFetchBatch,
  BillIngestDraft,
  BillSourceFetchOutcome,
} from "../types";
import {
  failedBillSourceHttpOutcome,
  failedBillSourceOutcome,
  failedBillSourceRequestOutcome,
  finalizeBillSourceMapping,
} from "../source-outcome";
import { statusToStage } from "../stage";

const SOURCE_ID = "uk_parliament";

interface RawBill {
  billId?: number;
  shortTitle?: string;
  longTitle?: string;
  lastUpdate?: string;
  introducedSittingDate?: string;
  currentStage?: { description?: string };
  currentHouse?: string;
}

interface UKApiResponse {
  items?: unknown;
}

function isoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

async function fetchRaw(
  take: number,
): Promise<{ rows: RawBill[]; outcome: BillSourceFetchOutcome }> {
  try {
    const res = await fetchPublisher(
      `https://bills-api.parliament.uk/api/v1/Bills?SortOrder=DateUpdatedDescending&Take=${take}`,
      { cache: "no-store" },
    );
    if (!res.ok) {
      return {
        rows: [],
        outcome: failedBillSourceHttpOutcome(SOURCE_ID, res.status),
      };
    }
    let json: UKApiResponse;
    try {
      json = (await res.json()) as UKApiResponse;
    } catch {
      return {
        rows: [],
        outcome: failedBillSourceOutcome(
          SOURCE_ID,
          "source_payload_invalid",
          "UK Parliament response was not valid JSON",
        ),
      };
    }
    if (!json || typeof json !== "object" || !Array.isArray(json.items)) {
      return {
        rows: [],
        outcome: failedBillSourceOutcome(
          SOURCE_ID,
          "source_schema_invalid",
          "response omitted the items array",
        ),
      };
    }
    if (json.items.length === 0) {
      return {
        rows: [],
        outcome: failedBillSourceOutcome(
          SOURCE_ID,
          "source_empty_unexpected",
          "UK Parliament bill feed returned no records",
        ),
      };
    }
    return {
      rows: json.items as RawBill[],
      outcome: {
        sourceId: SOURCE_ID,
        status: "success",
        fetched: json.items.length,
        mapped: 0,
      },
    };
  } catch (error) {
    return {
      rows: [],
      outcome: failedBillSourceRequestOutcome(SOURCE_ID, error),
    };
  }
}

/** Sync-shaped fetch — returns a source-evidenced `BillFetchBatch`. */
export async function fetchUKBillsForSync(opts: {
  jurisdictionId: string;
  /** UK API caps at 100 per page; default 100. */
  limit?: number;
}): Promise<BillFetchBatch> {
  const fetched = await fetchRaw(opts.limit ?? 100);
  if (fetched.outcome.status === "failed") {
    return { drafts: [], sourceOutcomes: [fetched.outcome] };
  }

  const drafts = fetched.rows.flatMap((b): BillIngestDraft[] => {
    const introduced = isoDate(b.introducedSittingDate);
    const lastAction = isoDate(b.lastUpdate) ?? introduced;
    if (!lastAction) return [];
    return [
      {
        jurisdictionId: opts.jurisdictionId,
        bodyId: null,
        sourceId: SOURCE_ID,
        externalId: String(b.billId ?? "0"),
        title: b.shortTitle ?? b.longTitle ?? "Untitled",
        longTitle:
          b.longTitle && b.shortTitle && b.longTitle !== b.shortTitle
            ? b.longTitle
            : null,
        stage: statusToStage(b.currentStage?.description),
        rawStatus: b.currentStage?.description ?? null,
        introducedDate: introduced,
        lastActionDate: lastAction,
        lastActionText: b.currentStage?.description ?? null,
        sponsorName: null,
        sponsorParty: null,
        url: `https://bills.parliament.uk/bills/${b.billId}`,
        textUrl: null,
        voteYes: null,
        voteNo: null,
        voteAbstain: null,
        raw: b,
      },
    ];
  });

  return {
    drafts,
    sourceOutcomes: [
      finalizeBillSourceMapping(fetched.outcome, drafts.length, {
        zeroMappedError: `${fetched.rows.length} UK Parliament record(s) produced zero mappable bill drafts`,
      }),
    ],
  };
}
