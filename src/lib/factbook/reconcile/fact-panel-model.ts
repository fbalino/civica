/**
 * Fact source panel view model.
 *
 * Country pages ship only a compact source reference for each reconciled
 * value (`FactSourceRef`). The reconciliation detail a reader sees when a
 * panel opens (evidence relationship, resolver trace, every source row) is
 * built here, on the server, and fetched on demand from
 * `/api/facts/:jurisdictionId/:factKey/panel`. This module owns all panel
 * formatting so the page bundle carries none of it.
 */
import { statedPublisherVintage } from "./publisher-vintage";
import { reconciliation } from "@/lib/content/site-state";
import { growthMethodologyLabel } from "@/lib/data/growth-methodology";
import { parseDataValueStatus } from "@/lib/data/value-state";
import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { sourceName } from "./api";
import {
  buildFactEvidenceSummary,
  lineageForFactRow,
} from "./fact-evidence-summary";
import { factFormat, factNumber } from "./fact-format";
import { formatPublisherDate, storedPublisherDate } from "./publisher-date";
import { describeSources, shownWhen, sourcesDiffer } from "./source-comparison";
import type { FactRow, ResolverOutput } from "./types";
import { formatPublicDate } from "@/lib/i18n/presentation";

/**
 * The compact, always-rendered handle for a reconciled value: enough to draw
 * the source dot and its accessible name, and to request the full panel.
 */
export interface FactSourceRef {
  jurisdictionId: string;
  factKey: string;
  canonicalSourceId: string | null;
  canonicalValueNumeric: number | null;
  /** The canonical row this page rendered; the panel compares against it. */
  canonicalRowId: string | null;
  canonicalRetrievedAt: string | null;
  isDisputed: boolean;
  /** The year or month shown, so a card has its headline before its sources. */
  when: string | null;
  /** Two measurements for the year shown differ after rounding. */
  differs: boolean;
  /** No publisher on record has measured it: the figure shown is a forecast. */
  isForecast?: boolean;
}

export function factSourceRefOf(
  output: ResolverOutput,
  factKey: string = output.factKey,
): FactSourceRef {
  return {
    jurisdictionId: output.jurisdictionId,
    factKey,
    canonicalSourceId: output.canonical?.sourceId ?? null,
    canonicalValueNumeric: output.canonical?.factValueNumeric ?? null,
    canonicalRowId: output.canonical?.id ?? null,
    canonicalRetrievedAt: output.canonical?.retrievedAt ?? null,
    isDisputed: output.isDisputed,
    when: shownWhen(output),
    differs: sourcesDiffer(output, factKey),
    ...(output.canonical?.valueType === "projected" ? { isForecast: true } : {}),
  };
}

/**
 * Format a single resolver row's value for display. Shared by the factbook
 * structured-section "Civica canonical (reconciled)" leaf and the source
 * panel so the headline row and the panel's first row stay consistent
 * (`~/civica/plan/factbook-multi-year-rendering-v1.md`).
 */
export function formatFactRowValue(row: FactRow, factKey: string): string {
  return formatValue(row, factKey);
}

function formatValue(row: FactRow, factKey: string): string {
  // The Factbook prints its year and "est." with the number; those stay. A
  // bare number from an API gets its commas, currency, or percent here.
  if (row.factValue && !/^-?\d+(\.\d+)?$/.test(row.factValue.trim())) return row.factValue;
  const number = factNumber({ ...row, factKey });
  return number === null ? (row.factValue ?? "—") : factFormat(factKey).value(number);
}

function formatAsOf(row: FactRow): string {
  const publisherDate = storedPublisherDate(row.valueJson);
  if (publisherDate) {
    return `${formatPublisherDate(publisherDate)} (${publisherDate.precision} precision)`;
  }
  if (row.asOf) {
    return formatPublicDate(row.asOf, "month");
  }
  if (row.factYear) return String(row.factYear);
  return "—";
}

function buildSourceUrl(row: FactRow): string | null {
  if (row.sourceUrl) return row.sourceUrl;
  if (row.sourceId === "wikidata" && row.wikidataQid && row.wikidataPid) {
    return `https://www.wikidata.org/wiki/${row.wikidataQid}#${row.wikidataPid}`;
  }
  return null;
}

function shouldStackValue(value: string): boolean {
  return value.length > 40;
}

export function buildFactSourcePanel(
  factKey: string,
  resolverOutput: ResolverOutput,
  jurisdictionIso3: string | null = resolverOutput.jurisdictionIso3 ?? null,
): FactSourcePanel {
  const canonicalId = resolverOutput.canonical?.id ?? null;
  const evidence = buildFactEvidenceSummary(resolverOutput, jurisdictionIso3);

  const { rows, comparison } = describeSources(resolverOutput, factKey, jurisdictionIso3, {
    urlOf: buildSourceUrl,
    nameOf: sourceName,
  });

  return {
    schemaVersion: "fact-source-panel/v1",
    jurisdictionId: resolverOutput.jurisdictionId,
    factKey,
    isDisputed: resolverOutput.isDisputed,
    canonicalId,
    canonicalRetrievedAt: resolverOutput.canonical?.retrievedAt ?? null,
    evidence: {
      posture: evidence.posture,
      heading: evidence.heading,
      explanation: evidence.explanation,
      rationale: evidence.rationale,
    },
    trace: resolverOutput.decisionTrace.map((step) => ({
      code: step.code,
      detail: step.detail,
    })),
    rows: rows.map(({ row, reader }) => {
      const value = formatValue(row, factKey);
      const lineage = lineageForFactRow(row, factKey, jurisdictionIso3);
      return {
        id: row.id,
        sourceLabel: sourceName(row.sourceId),
        isCanonical: row.id === canonicalId,
        isRejected: row.status === "rejected",
        isProjected: row.valueType === "projected",
        stackedValue: shouldStackValue(value),
        value,
        valueStatus: parseDataValueStatus(row.valueStatus),
        valueStatusReason: row.valueStatusReason ?? null,
        asOfText: formatAsOf(row),
        vintageLabel: statedPublisherVintage(row.upstreamVintageLabel),
        growthBasisLabel: row.growthMethodology
          ? growthMethodologyLabel(row.growthMethodology)
          : null,
        sourceUrl: buildSourceUrl(row),
        statusReason: row.statusReason,
        producingFamily: lineage.familyId,
        relationship: lineage.relationship,
        independentEligible: lineage.independentEligible,
        ...reader,
      };
    }),
    comparison,
    methodology: {
      version: reconciliation.version.replace(/-beta$/, ""),
      isBeta: reconciliation.status === "beta",
    },
  };
}
