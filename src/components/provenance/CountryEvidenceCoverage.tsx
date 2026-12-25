import Link from "next/link";
import type { ReactNode } from "react";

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
import { inSentence } from "@/lib/text/place-in-sentence";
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
        reason="The count could not be made when this page was built."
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
      property: "Kinds of fact held",
      count: facts,
      denominator: `${number.format(registered)} kinds Civica looks for`,
      meaning:
        "Kinds of fact with at least one figure in use for this place.",
    },
    {
      property: "Kinds of fact not held",
      count: model.coverage.noActiveFactGroup,
      denominator: `${number.format(registered)} kinds Civica looks for`,
      meaning:
        "Civica holds no figure in use. Some do not apply to every place, and some do not exist.",
    },
    {
      property: "With a source for every figure",
      count: model.coverage.sourceLinkedFactGroups,
      denominator: `${number.format(facts)} kinds held`,
      meaning:
        "Each figure leads to its source, the source’s terms, and an address.",
    },
    {
      property: "From one source",
      count: model.coverage.oneSourceFactGroups,
      denominator: `${number.format(facts)} kinds held`,
      meaning:
        "There is nothing to compare it with, so Civica says nothing about agreement.",
    },
    {
      property: "From two producers or more",
      count: model.coverage.twoPlusIndependentFamilyFactGroups,
      denominator: `${number.format(facts)} kinds held`,
      meaning:
        "At least two were measured by producers that do not draw on each other. A source that repeats another does not count.",
    },
    {
      property: "Sources that agree",
      count: model.resolver.withinToleranceAgreement,
      denominator: model.resolver.available
        ? `${number.format(model.resolver.multiSourceFactGroups ?? 0)} kinds that can be compared today`
        : "Not available now",
      meaning:
        "Several sources stay within the distance Civica allows for that kind of fact.",
    },
    {
      property: "Sources that differ",
      count: model.resolver.resolverSelectedDifference,
      denominator: model.resolver.available
        ? `${number.format(model.resolver.multiSourceFactGroups ?? 0)} kinds that can be compared today`
        : "Not available now",
      meaning:
        "Several sources are further apart, and Civica’s fixed order of sources decides which is shown.",
    },
    {
      property: "Open disputes",
      count: model.coverage.unresolvedDisputes,
      denominator: `${number.format(facts)} kinds held`,
      meaning:
        "A conflict between sources is on file and has not been settled.",
    },
    {
      property: "Figures not checked lately",
      count: model.coverage.staleLiveRows,
      denominator: "Figures in use",
      meaning:
        "Not from an archive, and last retrieved more than 180 days before this check.",
    },
  ];

  return (
    <Table>
      <thead>
        <tr>
          <th>What is counted</th>
          <th className="num">Count</th>
          <th>Out of</th>
          <th>What it means</th>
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
  source,
}: {
  slug: string;
  iso3: string | null;
  countryName: string;
  resolverFacts: Record<string, ResolverOutput> | null;
  /** Whose count this is, as the page notes it. */
  source: ReactNode;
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
          title={`${totals.held} of ${totals.size} kinds of fact are on record for ${inSentence(countryName)}, ${totals.independent === 0 ? "none" : totals.independent} of them from two producers`}
          description={
            <>
              <p>Each cell says how many of a subject’s kinds of fact Civica holds. The stronger its color, the more is missing.</p>
              <p>Two sources that repeat one producer count as several sources, but not as two producers. This describes Civica&apos;s records. It does not grade the country.</p>
            </>
          }
          unit="kinds of fact"
          groupLabel="Subject"
          counts="held"
          groups={groups}
          fields={COVERAGE_FIELDS}
          source={
            <>
              {source}
              <Link href="/country/methodology/reconciliation#how-civica-chooses">How Civica chooses between sources</Link>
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
