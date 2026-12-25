import { readerName } from "@/lib/jurisdictions/reader-names";
import { formatPublicDate } from "@/lib/i18n/presentation";
import type { Metadata } from "next";
import Link from "next/link";
import { Table, DataTable, type Column } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { BarList, DividedBar } from "@/components/charts/distribution";
import { CHART_AMOUNT, CHART_AMOUNT_SOFT, CHART_AMOUNT_STRONG } from "@/lib/charts";
import { factTitle } from "@/lib/factbook/reconcile/fact-format";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import type { ReaderSidebarItem } from "@/components/editorial/ReaderSidebar";
import rawReport from "@/lib/provenance/fact-coverage.generated.json";
import type { FactCoverageReport } from "@/lib/provenance/fact-coverage";
import rawReconciliationAudit from "@/lib/factbook/reconcile/reconciliation-audit.generated.json";
import type { ReconciliationAuditReport } from "@/lib/factbook/reconcile/reconciliation-audit";
import { Notice } from "@/components/editorial/Notice";

export const metadata: Metadata = {
  title: "Fact Provenance Coverage — Methodology",
  description:
    "Generated statement and country fact-key provenance coverage, source depth, dispute, and staleness metrics for Civica Atlas.",
  alternates: {
    canonical: "https://civicaatlas.org/methodology/provenance-coverage",
  },
};

const report = rawReport as FactCoverageReport;
const reconciliationAudit = rawReconciliationAudit as ReconciliationAuditReport;
const number = new Intl.NumberFormat("en-US");
const percent = (value: number, denominator: number) =>
  denominator === 0 ? "—" : `${((value / denominator) * 100).toFixed(1)}%`;

const SIDEBAR_ITEMS: ReaderSidebarItem[] = [
  { id: "snapshot", label: "Current snapshot" },
  { id: "definitions", label: "Definitions" },
  { id: "statements", label: "Statement ledger" },
  { id: "reconciliation", label: "Reconciliation policies" },
  { id: "fact-keys", label: "By fact" },
  { id: "countries", label: "By country or area" },
  { id: "limitations", label: "Limitations" },
  { id: "machine-readable", label: "Machine-readable" },
];

/** A fact is named as the site names it. Its key, which the API uses, stands under it. */
const factName = (row: { id: string }) => (
  <>
    {factTitle(row.id)}
    <span className="data-table__meta">{row.id}</span>
  </>
);

type CoverageRow = FactCoverageReport["byFactKey"][number];

/** The columns both long lists share, after the name of the row. */
const COVERAGE_COLUMNS: readonly Column<CoverageRow>[] = [
  { id: "facts", label: "Facts", numeric: true, cell: (row) => number.format(row.facts), sortValue: (row) => row.facts },
  { id: "linked", label: "Linked", numeric: true, priority: 2, cell: (row) => number.format(row.sourceLinkedFacts), sortValue: (row) => row.sourceLinkedFacts },
  { id: "one-source", label: "One source", numeric: true, cell: (row) => number.format(row.oneSourceFacts), sortValue: (row) => row.oneSourceFacts },
  { id: "2-independent", label: "2+ independent", numeric: true, cell: (row) => number.format(row.twoPlusIndependentSourceFacts), sortValue: (row) => row.twoPlusIndependentSourceFacts },
  { id: "disputes", label: "Disputes", numeric: true, priority: 2, cell: (row) => number.format(row.unresolvedDisputes), sortValue: (row) => row.unresolvedDisputes },
  { id: "stale-rows", label: "Stale rows", numeric: true, priority: 2, cell: (row) => number.format(row.staleRows), sortValue: (row) => row.staleRows },
];

/** Facts with a second producer somewhere, most first: where a comparison is possible at all. */
const compared = report.byFactKey
  .filter((row) => row.twoPlusIndependentSourceFacts > 0)
  .sort((a, b) => b.twoPlusIndependentSourceFacts - a.twoPlusIndependentSourceFacts);

/** Several publishers that lead back to one producer, or to compilations that do not say where a figure comes from. */
const severalSources = report.facts.total - report.facts.oneSource - report.facts.twoPlusIndependentSources;

const summaryRows = [
  [
    "Active source rows",
    report.facts.activeRows,
    "Individual active publisher observations.",
  ],
  [
    "Country/fact-key groups",
    report.facts.total,
    "The report's fact denominator: one jurisdiction plus one fact key.",
  ],
  [
    "Source-linked facts",
    report.facts.sourceLinked,
    "Every active observation in the group resolves to a source registry row, license, and row or source URL.",
  ],
  [
    "Single-source facts",
    report.facts.oneSource,
    "Groups with exactly one distinct source ID.",
  ],
  [
    "Several sources, fewer than two independent",
    severalSources,
    "Groups with two or more source IDs that lead back to one producing family, or to compilations and projections, which never count as independent.",
  ],
  [
    "Two-plus independent-source facts",
    report.facts.twoPlusIndependentSources,
    "Groups with at least two distinct claim-level producing families after republishers are collapsed.",
  ],
  [
    "Unresolved disputes",
    report.facts.unresolvedDisputes,
    "Groups with an open or in-review data dispute.",
  ],
  [
    "Stale live rows",
    report.facts.staleRows,
    `Non-frozen active rows retrieved more than ${report.staleness.liveRowThresholdDays} days before this snapshot.`,
  ],
] as const;

export default function ProvenanceCoveragePage() {
  const generatedDate = formatPublicDate(report.generatedAt, "dateTime");

  return (
    <MethodologyLayout
      header={{
        title: "Fact provenance coverage",
        breadcrumbs: [{ label: "Methodology", href: "/methodology" }, { label: "Fact provenance" }],
        description: (
          <>
            A generated audit of the source depth, linkage, disputes, and operational freshness behind Civica&apos;s
            country fact-key and statement ledgers.
          </>
        ),
      }}
      items={SIDEBAR_ITEMS}
    >
      {/* PUBLIC_CLAIM: methodology.dataset-provenance-coverage */}
        <section id="snapshot" className="editorial-section">
          <h2>Current snapshot</h2>
          <p>
            Generated {generatedDate} from the live database under schema{" "}
            <code>{report.schemaVersion}</code>. It covers{" "}
            {number.format(report.facts.distinctJurisdictions)} country or area
            records and {number.format(report.facts.distinctFactKeys)} fact
            keys.
          </p>
          <DividedBar
            title={`${number.format(report.facts.oneSource)} of ${number.format(report.facts.total)} facts rest on a single source`}
            description={`Every fact, by what stands behind it. One fact is one country or area and one fact key. ${number.format(report.facts.sourceLinked)} of ${number.format(report.facts.total)} are linked to their source.`}
            source={<>Civica database, read {generatedDate}. Counted by Civica.</>}
            measure="Facts"
            rowName="What stands behind the fact"
            whole={report.facts.total}
            parts={[
              { id: "one", label: "One source", value: report.facts.oneSource, color: CHART_AMOUNT_SOFT },
              { id: "several", label: "Several sources, fewer than two independent producers", value: severalSources, color: CHART_AMOUNT },
              { id: "independent", label: "Two or more independent producers", value: report.facts.twoPlusIndependentSources, color: CHART_AMOUNT_STRONG },
            ]}
          />
          <DataTable
            caption="Provenance measures across active facts"
            captionHidden
            narrow="stack"
            rows={summaryRows}
            rowKey={([label]) => label}
            columns={[
              { id: "metric", label: "Metric", cell: ([label]) => label },
              { id: "count", label: "Count", numeric: true, cell: ([, value]) => number.format(value) },
              { id: "share-of-facts", label: "Share of facts", numeric: true, absent: "not_applicable", cell: ([label, value]) => (label === "Active source rows" ||
                    label === "Stale live rows"
                      ? null
                      : percent(value, report.facts.total)) },
              { id: "meaning", label: "Meaning", cell: ([, , meaning]) => meaning },
            ]}
          />
        </section>

        <section id="definitions" className="editorial-section">
          <h2>What the counts mean</h2>
          <p>
            A <strong>fact</strong> in this report is one active
            jurisdiction/fact-key group, regardless of how many publisher rows
            sit behind it. A source-linked fact passes only when every active
            row in the group resolves to a source record with a license and a
            usable row-level or source-level URL.
          </p>
          <p>{report.independence.rule}</p>
          <p>{report.staleness.rule}</p>
        </section>

        <section id="statements" className="editorial-section">
          <h2>Statement ledger</h2>
          <p>
            The statement ledger is measured separately because its subjects
            include terms, elections, legislature-party rows, constitutions, and
            jurisdictions—not only country fact keys.
          </p>
          <DataTable
            caption="Statements by subject"
            captionHidden
            rows={report.statements.bySubjectTable}
            rowKey={(row) => row.subjectTable}
            columns={[
              { id: "subject-table", label: "Subject table", cell: (row) => row.subjectTable },
              { id: "statements", label: "Statements", numeric: true, cell: (row) => number.format(row.total) },
              { id: "source-linked", label: "Source-linked", numeric: true, cell: (row) => number.format(row.sourceLinked) },
            ]}
          />
          <p>
            Total: {number.format(report.statements.sourceLinked)} of{" "}
            {number.format(report.statements.total)} statement rows are
            source-linked across{" "}
            {number.format(report.statements.distinctGroups)}{" "}
            distinct subject/predicate groups.
          </p>
        </section>

        <section id="reconciliation" className="editorial-section">
          <h2>Reconciliation policy coverage</h2>
          <p>
            Every canonical fact key has an explicit operating policy. Group A
            and C changes require manual review; Group B keys either pass
            through one source or enter the deterministic multi-source
            resolver. A registered key with no active observations is marked
            unsupported rather than presented as covered.
          </p>
          <Table>
            <thead>
              <tr>
                <th>Policy</th>
                <th className="num">Fact keys</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Single-source passthrough</td>
                <td className="num">
                  {number.format(
                    reconciliationAudit.registry.policyCounts
                      .single_source_passthrough,
                  )}
                </td>
              </tr>
              <tr>
                <td>Multi-source resolver</td>
                <td className="num">
                  {number.format(
                    reconciliationAudit.registry.policyCounts
                      .multi_source_resolver,
                  )}
                </td>
              </tr>
              <tr>
                <td>Manual review</td>
                <td className="num">
                  {number.format(
                    reconciliationAudit.registry.policyCounts.manual_review,
                  )}
                </td>
              </tr>
              <tr>
                <td>Unsupported</td>
                <td className="num">
                  {number.format(
                    reconciliationAudit.registry.policyCounts.unsupported,
                  )}
                </td>
              </tr>
            </tbody>
          </Table>
          <p>
            The complete audit lists the policy, reason, active rows,
            jurisdictions, source IDs, and lineage relationship for every key.
            Active source/fact relationships without a lineage rule cannot add
            an independent family.
          </p>
        </section>

        <section id="fact-keys" className="editorial-section">
          <h2>Coverage by fact key</h2>
          <BarList
            title={`${compared.length} of ${report.byFactKey.length} fact keys have a second independent producer for some country`}
            description="Countries and areas where two or more independent producers give the same fact."
            source={<>Civica database, read {generatedDate}. Counted by Civica.</>}
            measure="Countries and areas"
            rowName="Fact"
            rows={compared.map((row) => ({ id: row.id, label: factTitle(row.id), value: row.twoPlusIndependentSourceFacts }))}
          />
          <Disclosure summary="Every fact key" meta={number.format(report.byFactKey.length)}>
            <DataTable
              caption="Provenance by fact key"
              captionHidden
              rows={report.byFactKey}
              rowKey={(row) => row.id}
              columns={[
                { id: "fact-key", label: "Fact", cell: factName, sortValue: (row) => factTitle(row.id) },
                ...COVERAGE_COLUMNS,
              ]}
            />
          </Disclosure>
        </section>

        <section id="countries" className="editorial-section">
          <h2>Coverage by country or area</h2>
          <p>
            {number.format(report.byCountry.length)} countries and areas have at least one fact. Open the list to order it
            by any column.
          </p>
          <Disclosure summary="Every country or area" meta={number.format(report.byCountry.length)}>
            <DataTable
              caption="Provenance by country or area"
              captionHidden
              rows={report.byCountry.map((row) => ({ ...row, label: readerName(row.id, row.label) }))}
              rowKey={(row) => row.id}
              columns={[
                {
                  id: "country-or-area",
                  label: "Country or area",
                  cell: (row) => <Link href={`/country/${row.id}`} prefetch={false}>{row.label}</Link>,
                  sortValue: (row) => row.label,
                },
                ...COVERAGE_COLUMNS,
              ]}
            />
          </Disclosure>
        </section>

        <section id="limitations" className="editorial-section">
          <h2>Limitations</h2>
          <Notice tone="warning">{report.independence.limitation}</Notice>
          <p>
            This report measures database provenance contracts. It does not say
            that every compact UI renderer exposes all of that provenance at
            point of use. The separate{" "}
            <Link href="/methodology/approach#reader-pages">
              compact-surface audit
            </Link>{" "}
            measures that presentation question.
          </p>
          <p>
            The separate{" "}
            <Link href="/methodology/source-coverage">
              domain source-coverage dashboard
            </Link>{" "}
            reports operational freshness, country coverage, field completeness,
            source families, and known gaps for nine Atlas domains.
          </p>
        </section>

        <section id="machine-readable" className="editorial-section">
          <h2>Machine-readable report</h2>
          <p>
            The same checked report, including every country and fact-key row,
            is available at{" "}
            <a href="/api/provenance-coverage">
              <code>/api/provenance-coverage</code>
            </a>
            . The complete policy and lineage audit is available at{" "}
            <a href="/api/reconciliation-audit">
              <code>/api/reconciliation-audit</code>
            </a>
            . Regenerate them with <code>npm run generate:fact-coverage</code>{" "}
            and <code>npm run generate:reconciliation-audit</code>, then run the
            matching validation commands.
          </p>
        </section>
      </MethodologyLayout>
  );
}
