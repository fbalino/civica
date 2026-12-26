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

const SOURCE_ID = "congress_gov";

const TYPE_LABEL: Record<string, string> = {
  HR: "H.R.",
  HJRES: "H.J.Res.",
  HRES: "H.Res.",
  HCONRES: "H.Con.Res.",
  S: "S.",
  SJRES: "S.J.Res.",
  SRES: "S.Res.",
  SCONRES: "S.Con.Res.",
};

const TYPE_SLUG: Record<string, string> = {
  HR: "house-bill",
  S: "senate-bill",
  HJRES: "house-joint-resolution",
  SJRES: "senate-joint-resolution",
  HRES: "house-resolution",
  SRES: "senate-resolution",
  HCONRES: "house-concurrent-resolution",
  SCONRES: "senate-concurrent-resolution",
};

interface RawBill {
  title?: string;
  latestAction?: { text?: string; actionDate?: string };
  updateDate?: string;
  url?: string;
  congress?: number;
  type?: string;
  number?: number;
  introducedDate?: string;
}

interface CongressApiResponse {
  bills?: unknown;
}

function isoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

/** Hits the Congress.gov v3 API, which caps `limit` at 250 per request. */
async function fetchRaw(
  limit: number,
): Promise<{ rows: RawBill[]; outcome: BillSourceFetchOutcome }> {
  const apiKey = process.env.CONGRESS_API_KEY ?? "DEMO_KEY";
  try {
    const res = await fetchPublisher(
      `https://api.congress.gov/v3/bill?format=json&limit=${limit}&sort=updateDate+desc&api_key=${apiKey}`,
      { cache: "no-store" },
    );
    if (!res.ok) {
      return {
        rows: [],
        outcome: failedBillSourceHttpOutcome(SOURCE_ID, res.status),
      };
    }
    let json: CongressApiResponse;
    try {
      json = (await res.json()) as CongressApiResponse;
    } catch {
      return {
        rows: [],
        outcome: failedBillSourceOutcome(
          SOURCE_ID,
          "source_payload_invalid",
          "Congress.gov response was not valid JSON",
        ),
      };
    }
    if (!json || typeof json !== "object" || !Array.isArray(json.bills)) {
      return {
        rows: [],
        outcome: failedBillSourceOutcome(
          SOURCE_ID,
          "source_schema_invalid",
          "response omitted the bills array",
        ),
      };
    }
    if (json.bills.length === 0) {
      return {
        rows: [],
        outcome: failedBillSourceOutcome(
          SOURCE_ID,
          "source_empty_unexpected",
          "Congress.gov bill feed returned no records",
        ),
      };
    }
    return {
      rows: json.bills as RawBill[],
      outcome: {
        sourceId: SOURCE_ID,
        status: "success",
        fetched: json.bills.length,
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

function buildIdentifier(b: RawBill): string | undefined {
  const typeLabel = b.type ? (TYPE_LABEL[b.type] ?? b.type) : "";
  return typeLabel && b.number != null ? `${typeLabel} ${b.number}` : undefined;
}

function buildPublicUrl(b: RawBill): string {
  const typeSlug = b.type ? (TYPE_SLUG[b.type] ?? b.type.toLowerCase()) : "bill";
  return `https://www.congress.gov/bill/${b.congress}th-congress/${typeSlug}/${b.number}`;
}

/**
 * Sync-shaped fetch — returns a source-evidenced `BillFetchBatch` aligned to
 * the DB schema, ready for `summarize.ts` + `upsert.ts`.
 *
 * Caller supplies `jurisdictionId` because looking it up needs DB
 * access; the adapter is otherwise pure.
 */
export async function fetchUSBillsForSync(opts: {
  jurisdictionId: string;
  /** Number of bills to pull. Congress.gov caps at 250; default 100. */
  limit?: number;
}): Promise<BillFetchBatch> {
  const fetched = await fetchRaw(opts.limit ?? 100);
  if (fetched.outcome.status === "failed") {
    return { drafts: [], sourceOutcomes: [fetched.outcome] };
  }

  const drafts = fetched.rows.flatMap((b): BillIngestDraft[] => {
    const introduced = isoDate(b.introducedDate);
    const lastAction =
      isoDate(b.latestAction?.actionDate) ??
      isoDate(b.updateDate) ??
      introduced;
    if (!lastAction) return [];
    const identifier = buildIdentifier(b);
    const formalTitle = b.title ?? "Untitled";
    const displayTitle = identifier ?? formalTitle;
    const externalId = `${b.congress ?? "0"}-${b.type?.toLowerCase() ?? "x"}-${b.number ?? "0"}`;
    return [
      {
        jurisdictionId: opts.jurisdictionId,
        bodyId: null,
        sourceId: SOURCE_ID,
        externalId,
        title: displayTitle,
        longTitle: formalTitle !== displayTitle ? formalTitle : null,
        stage: statusToStage(b.latestAction?.text),
        rawStatus: b.latestAction?.text ?? null,
        introducedDate: introduced,
        lastActionDate: lastAction,
        lastActionText: b.latestAction?.text ?? null,
        sponsorName: null,
        sponsorParty: null,
        url: buildPublicUrl(b),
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
        zeroMappedError: `${fetched.rows.length} Congress.gov record(s) produced zero mappable bill drafts`,
      }),
    ],
  };
}
