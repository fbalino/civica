import { z } from "zod";
import { DATA_VALUE_STATUSES } from "@/lib/data/value-state";

/**
 * Kept in its own module (not `schemas.ts`) because the source-panel
 * client imports it to validate the response, and `schemas.ts` pulls in
 * every public API contract.
 */

/* ────────────────────────────────────────────────────────────────
 * Fact source panel (internal, on-demand reader panel)
 * ────────────────────────────────────────────────────────────────
 * `GET /api/facts/:jurisdictionId/:factKey/panel` returns the reconciliation
 * detail shown when a reader opens a value's source panel: the evidence
 * relationship, the full resolver trace, and every source row (canonical,
 * alternate, projected, rejected). Country pages ship only a compact source
 * reference; this document is fetched when a panel is opened. It is an
 * internal reader endpoint, not a documented public `/api/v1` route.
 */

export const zFactSourcePanelRow = z
  .object({
    id: z.string(),
    sourceLabel: z.string(),
    isCanonical: z.boolean(),
    isRejected: z.boolean(),
    isProjected: z.boolean(),
    stackedValue: z.boolean(),
    value: z.string(),
    valueStatus: z.enum(DATA_VALUE_STATUSES),
    valueStatusReason: z.string().nullable(),
    asOfText: z.string(),
    vintageLabel: z.string().nullable(),
    growthBasisLabel: z.string().nullable(),
    sourceUrl: z.string().nullable(),
    statusReason: z.string().nullable(),
    producingFamily: z.string(),
    relationship: z.string(),
    independentEligible: z.boolean(),
    /* What readers see. Built by `reconcile/source-comparison.ts`; the stored
       codes and reasons above stay as they are. */
    sourceId: z.string(),
    publisher: z.string(),
    role: z.enum(["shown", "measurement", "forecast", "not_used"]),
    display: z.string(),
    number: z.number().nullable(),
    /** The year the publisher prints beside the value. */
    year: z.number().int().nullable(),
    when: z.string(),
    /** Prices or growth basis, when publishers of this fact differ in it. */
    basis: z.string().nullable(),
    /** "UN projection made in 2024": kept among measurements, and called a projection by its producer. */
    projection: z.string().nullable(),
    remark: z.string().nullable(),
    pageUrl: z.string().nullable(),
    fileUrl: z.string().nullable(),
    edition: z.string().nullable(),
  })
  .strict();

/** How the records of one fact stand to each other, in words for readers. */
export const zFactSourceComparison = z
  .object({
    title: z.string(),
    unit: z.string().nullable(),
    choice: z.object({ code: z.string(), sentence: z.string() }).strict(),
    steps: z.array(z.object({ code: z.string(), title: z.string(), sentence: z.string() }).strict()),
    /**
     * `apart` and `same` compare measurements printed for the year shown, on
     * the same basis. The other kinds say why there is no gap to give.
     */
    spread: z
      .object({
        kind: z.enum(["apart", "same", "years", "basis", "words", "alone"]),
        amount: z.string().nullable(),
        share: z.number().nullable(),
        year: z.number().int().nullable(),
        /** Measurements compared, the shown one included. */
        count: z.number().int(),
      })
      .strict(),
    differs: z.boolean(),
    /** What the records show together, as a heading. */
    finding: z.string(),
    /** The same in a few words, for the line beside a value. */
    summary: z.string(),
    /** Round numbers for the one scale these records can share, or null when they cannot. */
    ticks: z.array(z.object({ value: z.number(), label: z.string() }).strict()).nullable(),
    sources: z.number().int(),
    forecasts: z.number().int(),
  })
  .strict();

export const zFactSourcePanel = z
  .object({
    schemaVersion: z.literal("fact-source-panel/v1"),
    jurisdictionId: z.string(),
    factKey: z.string(),
    isDisputed: z.boolean(),
    canonicalId: z.string().nullable(),
    canonicalRetrievedAt: z.string().nullable(),
    evidence: z
      .object({
        posture: z.enum([
          "single_source",
          "agreement",
          "resolver_selected",
          "unavailable",
        ]),
        heading: z.string(),
        explanation: z.string(),
        rationale: z.string(),
      })
      .strict(),
    trace: z.array(
      z.object({ code: z.string(), detail: z.string() }).strict(),
    ),
    rows: z.array(zFactSourcePanelRow),
    comparison: zFactSourceComparison,
    methodology: z
      .object({ version: z.string(), isBeta: z.boolean() })
      .strict(),
  })
  .strict();

export type FactSourcePanel = z.infer<typeof zFactSourcePanel>;
export type FactSourcePanelRow = z.infer<typeof zFactSourcePanelRow>;
export type FactSourceComparison = z.infer<typeof zFactSourceComparison>;
