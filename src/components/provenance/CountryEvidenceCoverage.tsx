import Link from "next/link";

import { CoverageMatrix } from "@/components/charts/world";
import { Table } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { DataValueState } from "@/components/DataValueState";
import type { ResolverOutput } from "@/lib/factbook/reconcile/types";
import rawAudit from "@/lib/factbook/reconcile/reconciliation-audit.generated.json";
import type { ReconciliationAuditReport } from "@/lib/factbook/reconcile/reconciliation-audit";
import {
  buildCountryEvidenceCoverage,
  type CountryEvidenceCoverage as CountryEvidenceCoverageModel,
} from "@/lib/provenance/country-evidence-coverage";
import rawCoverage from "@/lib/provenance/fact-coverage.generated.json";
import type { FactCoverageReport } from "@/lib/provenance/fact-coverage";
import { COVERAGE_FIELDS, coverageGroups, coverageTotals } from "@/lib/country/coverage-matrix";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { Notice } from "@/components/editorial/Notice";

const coverageReport = rawCoverage as FactCoverageReport;
const reconciliationAudit = rawAudit as ReconciliationAuditReport;

export const COUNTRY_EVIDENCE_SUPPORTED_FACT_KEYS =
  reconciliationAudit.factPolicies
    .filter((row) => row.policy !== "unsupported")
    .map((row) => row.factKey);

const number = new Intl.NumberFormat("en-US");

function Count({ value }: { value: number | null }) {
  if (value === null) {
    return (
      <DataValueState
        status="unknown"
        reason="The current resolver query was unavailable."
      />
    );
  }
  return number.format(value);
}

function EvidenceTable({ model }: { model: CountryEvidenceCoverageModel }) {
  const facts = model.coverage.heldFactKeyGroups;
  const registered = model.coverage.registeredFactKeys;
  const rows: Array<{
    property: string;
    count: number | null;
    denominator: string;
    meaning: string;
  }> = [
    {
      property: "Held fact-key groups",
      count: facts,
      denominator: `${number.format(registered)} registered keys`,
      meaning:
        "Registered fact keys with at least one active observation for this country or area.",
    },
    {
      property: "No active fact group",
      count: model.coverage.noActiveFactGroup,
      denominator: `${number.format(registered)} registered keys`,
      meaning:
        "Civica currently holds no active observation for the registered key. This can include genuine absence and keys that do not apply.",
    },
    {
      property: "Source-linked groups",
      count: model.coverage.sourceLinkedFactGroups,
      denominator: `${number.format(facts)} held groups`,
      meaning:
        "Every active observation resolves to source identity, terms, and a row- or source-level URL.",
    },
    {
      property: "One-source groups",
      count: model.coverage.oneSourceFactGroups,
      denominator: `${number.format(facts)} held groups`,
      meaning:
        "Only one source ID is present, so Civica makes no source-agreement claim.",
    },
    {
      property: "Two-plus producing families",
      count: model.coverage.twoPlusIndependentFamilyFactGroups,
      denominator: `${number.format(facts)} held groups`,
      meaning:
        "At least two measured observations resolve to distinct producing families after republishers are collapsed.",
    },
    {
      property: "Within-tolerance agreement",
      count: model.resolver.withinToleranceAgreement,
      denominator: model.resolver.available
        ? `${number.format(model.resolver.multiSourceFactGroups ?? 0)} current multi-source groups`
        : "Current resolver unavailable",
      meaning:
        "Multiple eligible source records agree under the fact key's registered comparison rule.",
    },
    {
      property: "Resolver-selected differences",
      count: model.resolver.resolverSelectedDifference,
      denominator: model.resolver.available
        ? `${number.format(model.resolver.multiSourceFactGroups ?? 0)} current multi-source groups`
        : "Current resolver unavailable",
      meaning:
        "Multiple eligible source records differ; the deterministic precedence rule selects the displayed row.",
    },
    {
      property: "Unresolved disputes",
      count: model.coverage.unresolvedDisputes,
      denominator: `${number.format(facts)} held groups`,
      meaning:
        "An open or in-review evidence conflict is recorded for the fact key.",
    },
    {
      property: "Stale live rows",
      count: model.coverage.staleLiveRows,
      denominator: "Active source rows",
      meaning:
        "Non-frozen rows older than the checked 180-day retrieval threshold.",
    },
  ];

  return (
    <Table className="country-evidence-coverage-table">
      <thead>
        <tr>
          <th>Evidence property</th>
          <th className="num">Count</th>
          <th>Denominator</th>
          <th>What it measures</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.property}>
            <td>{row.property}</td>
            <td className="num">
              <Count value={row.count} />
            </td>
            <td>{row.denominator}</td>
            <td>{row.meaning}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export function CountryEvidenceCoverage({
  slug,
  iso3,
  countryName,
  resolverFacts,
}: {
  slug: string;
  iso3: string | null;
  countryName: string;
  resolverFacts: Record<string, ResolverOutput> | null;
}) {
  const coverage = coverageReport.byCountry.find((row) => row.id === slug);
  if (!coverage) {
    return (
      <Notice tone="warning">
        Civica&apos;s last check of its records has no row for {countryName}.
        That is not a count of zero, and it says nothing about the place.
      </Notice>
    );
  }

  const model = buildCountryEvidenceCoverage({
    coverageSnapshotAt: coverageReport.generatedAt,
    coverage,
    registeredFactKeys: reconciliationAudit.factPolicies.length,
    resolverFacts,
  });
  const snapshotDate = formatPublicDate(model.coverageSnapshotAt, "long");
  const groups = resolverFacts ? coverageGroups(COUNTRY_EVIDENCE_SUPPORTED_FACT_KEYS, resolverFacts, iso3) : null;
  const totals = groups ? coverageTotals(groups) : null;

  return (
    <>
      {groups && totals ? (
        <CoverageMatrix
          beside
          title={`${totals.held} of ${totals.size} kinds of fact are on record for ${countryName}, ${totals.independent === 0 ? "none" : totals.independent} of them from two producers`}
          description={
            <>
              <p>The stronger a cell’s colour, the more is missing; its number says how many. The number beside a subject is how many kinds of fact it has at most.</p>
              <p>Two sources that repeat one producer count as several sources, but not as two producers. This describes Civica&apos;s records. It does not grade the country.</p>
            </>
          }
          unit="kinds of fact"
          groupLabel="Subject"
          groups={groups}
          fields={COVERAGE_FIELDS}
          source={
            <>
              Counted by Civica in its own records when this page was built. <Link href="/country/methodology/reconciliation">How Civica chooses between sources</Link>
            </>
          }
        />
      ) : (
        <Notice tone="warning">
          The count by subject is temporarily unavailable. The figures of the last full check are below.
        </Notice>
      )}
      <Disclosure summary="The last full check of these records" meta={snapshotDate}>
        <p>
          Held, linked, disputed, and stale facts are counted in a check of the whole atlas, so they can be older than the figure above. Agreement
          between sources is counted when this page is built. Civica makes no combined score of them. The{" "}
          <Link href="/methodology/provenance-coverage">provenance coverage report</Link> has every country.
        </p>
        <EvidenceTable model={model} />
      </Disclosure>
    </>
  );
}
