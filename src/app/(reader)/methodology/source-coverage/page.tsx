import type { Metadata } from "next";
import Link from "next/link";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { BarCell, BarList } from "@/components/charts/distribution";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import type { ReaderSidebarItem } from "@/components/editorial/ReaderSidebar";
import rawReport from "@/lib/provenance/domain-coverage.generated.json";
import type { DomainCoverageReport } from "@/lib/provenance/domain-coverage";
import { Tag } from "@/components/editorial/Tag";
import { Notice } from "@/components/editorial/Notice";

export const metadata: Metadata = {
  title: "Source Coverage by Domain — Methodology",
  description:
    "Generated source freshness, jurisdiction coverage, field completeness, source-family, gap, and alert reporting for every declared Civica Atlas domain.",
  alternates: {
    canonical: "https://civicaatlas.org/methodology/source-coverage",
  },
};

const report = rawReport as DomainCoverageReport;
const alertPolicy = report.domains[0].threshold;
const number = new Intl.NumberFormat("en-US");
const date = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      })
    : "Not recorded";

const SIDEBAR_ITEMS: ReaderSidebarItem[] = [
  { id: "snapshot", label: "Current snapshot" },
  ...report.domains.map((domain, i) => ({ id: domain.id, label: domain.label, group: i === 0 ? "The domains" : undefined })),
  { id: "thresholds", label: "Thresholds", group: "The report" },
  { id: "machine-readable", label: "Machine-readable" },
];

const complete = report.domains.filter((domain) => domain.jurisdictionsCovered === report.scope.eligibleJurisdictions).length;

export default function SourceCoveragePage() {
  return (
    <MethodologyLayout
      header={{
        title: "Source coverage by domain",
        breadcrumbs: [{ label: "Methodology", href: "/methodology" }, { label: "Source coverage" }],
        description: (
          <>
            A generated operational view of where Civica has records, how complete their important fields are, which
            source families support them, and which gaps currently require attention.
          </>
        ),
      }}
      items={SIDEBAR_ITEMS}
    >
      {/* PUBLIC_CLAIM: methodology.domain-source-coverage */}
        <section id="snapshot" className="editorial-section">
          <h2>Current snapshot</h2>
          <p>
            Generated {date(report.generatedAt)} UTC under contract{" "}
            <code>{report.schemaVersion}</code>. Country coverage uses{" "}
            {number.format(report.scope.eligibleJurisdictions)}{" "}
            <code>{report.scope.eligibleClass}</code> rows from{" "}
            <code>{report.scope.jurisdictionTaxonomy}</code>.
          </p>
          <p>{report.scope.rule}</p>
          <BarList
            title={`${complete} of ${report.domains.length} domains have a record for every eligible country`}
            description={`Sovereign states with at least one record, out of ${number.format(report.scope.eligibleJurisdictions)}.`}
            source={<>Civica database, read {date(report.generatedAt)} UTC. Counted by Civica.</>}
            measure="Sovereign states with a record"
            rowName="Domain"
            outOf={report.scope.eligibleJurisdictions}
            rows={[...report.domains]
              .sort((a, b) => b.jurisdictionsCovered - a.jurisdictionsCovered)
              .map((domain) => ({ id: domain.id, label: domain.label, value: domain.jurisdictionsCovered }))}
          />
          <DataTable
            caption="Coverage of the nine domains"
            captionHidden
            rows={report.domains}
            rowKey={(domain) => domain.id}
            columns={[
              { id: "domain", label: "Domain", cell: (domain) => (<Link href={`#${domain.id}`}>{domain.label}</Link>) },
              { id: "status", label: "Status", cell: (domain) => (<Tag
                      tone={domain.status === "current" ? "success" : "warning"}
                    >
                      {domain.status === "current" ? "Current" : "Attention"}
                    </Tag>) },
              { id: "records", label: "Records", numeric: true, cell: (domain) => number.format(domain.recordCount) },
              { id: "jurisdictions", label: "Jurisdictions", numeric: true, cell: (domain) => (<>{number.format(domain.jurisdictionsCovered)} /{" "}
                    {number.format(domain.eligibleJurisdictions)}</>) },
              { id: "coverage", label: "Coverage", numeric: true, cell: (domain) => <>{domain.countryCoveragePercent.toFixed(1)}%</> },
              { id: "last-successful-run", label: "Last successful run", cell: (domain) => (<>{date(domain.lastSuccessfulRun)}
                    {domain.lastSuccessfulRun ? " UTC" : ""}</>) },
            ]}
          />
        </section>

        <section className="editorial-section">
          <h2>The domains</h2>
          <p>
            Each one opens to its alerts, the completeness of its fields, its sources and their last successful run, and
            its known gaps.
          </p>
          {report.domains.map((domain) => (
            <Disclosure
              key={domain.id}
              summary={<h3 id={domain.id}>{domain.label}</h3>}
              meta={
                <Tag tone={domain.status === "current" ? "success" : "warning"}>
                  {domain.alerts.length > 0 ? `${domain.alerts.length} ${domain.alerts.length === 1 ? "alert" : "alerts"}` : "Current"}
                </Tag>
              }
            >
            <p>
              {number.format(domain.recordCount)} {domain.recordLabel};{" "}
              {number.format(domain.jurisdictionsCovered)} of{" "}
              {number.format(domain.eligibleJurisdictions)} eligible
              jurisdictions have at least one record.
            </p>
            {domain.alerts.length > 0 && (
              <Notice tone="warning">
                <strong>
                  {domain.alerts.length} threshold alert
                  {domain.alerts.length === 1 ? "" : "s"}.
                </strong>{" "}
                {domain.alerts.map((alert) => alert.message).join(" ")}
              </Notice>
            )}
            <p>
              Release readiness: {domain.releaseReadiness.replaceAll("_", " ")}.
              Below-threshold domains remain visible with this status and their
              known gaps; they are not described as complete.
            </p>
            <h4>Field completeness</h4>
            <DataTable
              caption="Fields of this domain"
              captionHidden
              rows={domain.completeness}
              rowKey={(metric) => metric.field}
              columns={[
                { id: "field", label: "Field", cell: (metric) => metric.label },
                { id: "complete", label: "Complete", numeric: true, cell: (metric) => number.format(metric.complete) },
                { id: "total", label: "Total", numeric: true, cell: (metric) => number.format(metric.total) },
                { id: "share", label: "Share", numeric: true, cell: (metric) => (<BarCell value={metric.percent} max={100} open>{metric.percent.toFixed(1)}%</BarCell>) },
              ]}
            />
            <h4>Source families and freshness</h4>
            <DataTable
              caption="Sources of this domain"
              captionHidden
              narrow="stack"
              rows={domain.sources}
              rowKey={(source) => source.id}
              columns={[
                { id: "source", label: "Source", cell: (source) => source.label },
                { id: "family", label: "Family", cell: (source) => source.family.replaceAll("_", " ") },
                { id: "last-successful-run", label: "Last successful run", cell: (source) => (<>{date(source.lastSuccessfulRun)}
                      {source.lastSuccessfulRun ? " UTC" : ""}</>) },
              ]}
            />
            <h4>Known gaps</h4>
            <ul>
              {domain.knownGaps.map((gap) => (
                <li key={gap}>{gap}</li>
              ))}
            </ul>
            </Disclosure>
          ))}
        </section>

        <section id="thresholds" className="editorial-section">
          <h2>How alerts work</h2>
          <p>
            The checked policy currently warns when jurisdiction coverage falls
            below {alertPolicy.countryCoverageWarnBelow}% or a measured field
            falls below {alertPolicy.fieldCompletenessWarnBelow}%, when the
            latest successful run is older than {alertPolicy.staleAfterDays}{" "}
            days, or when a run timestamp is unavailable. Source families are
            checked separately so a recent source cannot conceal a stale or
            unrecorded companion source. Alerts disclose operating debt; they do
            not convert partial coverage into a release claim.
          </p>
        </section>

        <section id="machine-readable" className="editorial-section">
          <h2>Machine-readable report</h2>
          <p>
            The same checked rows and alert messages are available at{" "}
            <Link href="/api/source-coverage">
              <code>/api/source-coverage</code>
            </Link>
            . The separate{" "}
            <Link href="/methodology/provenance-coverage">
              fact provenance report
            </Link>{" "}
            measures source linkage and independent-source depth at fact-key
            level.
          </p>
        </section>
      </MethodologyLayout>
  );
}
