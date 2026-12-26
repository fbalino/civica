import type { ResolverOutput } from "@/lib/factbook/reconcile/types";
import type { CoverageBreakdown } from "./fact-coverage";

export const COUNTRY_EVIDENCE_COVERAGE_VERSION =
  "country-evidence-coverage/v1" as const;

export type CountryEvidenceCoverage = {
  schemaVersion: typeof COUNTRY_EVIDENCE_COVERAGE_VERSION;
  coverageSnapshotAt: string;
  coverage: {
    /** Kinds of fact Civica holds for at least one place: the most a place could have, and what the page counts out of. */
    factKeysHeldAnywhere: number;
    heldFactKeyGroups: number;
    noActiveFactGroup: number;
    sourceLinkedFactGroups: number;
    oneSourceFactGroups: number;
    twoPlusIndependentFamilyFactGroups: number;
    unresolvedDisputes: number;
    staleLiveRows: number;
  };
  resolver: {
    available: boolean;
    evaluatedFactGroups: number | null;
    multiSourceFactGroups: number | null;
    withinToleranceAgreement: number | null;
    resolverSelectedDifference: number | null;
  };
};

function eligibleSourceCount(output: ResolverOutput): number {
  const active = output.all.filter((row) => row.status === "active");
  const measured = active.filter((row) => row.valueType !== "projected");
  const pool = measured.length > 0 ? measured : active;
  return new Set(pool.map((row) => row.sourceId)).size;
}

function isWithinToleranceAgreement(output: ResolverOutput): boolean {
  if (output.decisionReason === "canonical_only_legacy") return false;
  if (output.agreementStatus !== undefined) {
    return output.agreementStatus === "within_tolerance";
  }
  return output.decisionReason === "agreement";
}

export function buildCountryEvidenceCoverage(input: {
  coverageSnapshotAt: string;
  coverage: CoverageBreakdown;
  factKeysHeldAnywhere: number;
  resolverFacts: Record<string, ResolverOutput> | null;
}): CountryEvidenceCoverage {
  if (!Number.isFinite(Date.parse(input.coverageSnapshotAt))) {
    throw new Error("invalid coverage snapshot time");
  }
  if (input.coverage.facts > input.factKeysHeldAnywhere) {
    throw new Error("country fact groups exceed the kinds of fact held for any place");
  }
  const outputs = input.resolverFacts
    ? Object.values(input.resolverFacts).filter((output) => output.canonical)
    : null;
  const agreement =
    outputs?.filter(
      (output) =>
        eligibleSourceCount(output) > 1 && isWithinToleranceAgreement(output),
    ).length ?? null;
  const multiSource =
    outputs?.filter((output) => eligibleSourceCount(output) > 1).length ?? null;
  const selectedDifference =
    outputs?.filter(
      (output) =>
        eligibleSourceCount(output) > 1 && !isWithinToleranceAgreement(output),
    ).length ?? null;

  return {
    schemaVersion: COUNTRY_EVIDENCE_COVERAGE_VERSION,
    coverageSnapshotAt: input.coverageSnapshotAt,
    coverage: {
      factKeysHeldAnywhere: input.factKeysHeldAnywhere,
      heldFactKeyGroups: input.coverage.facts,
      noActiveFactGroup: input.factKeysHeldAnywhere - input.coverage.facts,
      sourceLinkedFactGroups: input.coverage.sourceLinkedFacts,
      oneSourceFactGroups: input.coverage.oneSourceFacts,
      twoPlusIndependentFamilyFactGroups:
        input.coverage.twoPlusIndependentSourceFacts,
      unresolvedDisputes: input.coverage.unresolvedDisputes,
      staleLiveRows: input.coverage.staleRows,
    },
    resolver: {
      available: outputs !== null,
      evaluatedFactGroups: outputs?.length ?? null,
      multiSourceFactGroups: multiSource,
      withinToleranceAgreement: agreement,
      resolverSelectedDifference: selectedDifference,
    },
  };
}
