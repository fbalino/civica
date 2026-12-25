import type { Metadata } from "next";
import Link from "next/link";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { StatPair, StatPairs } from "@/components/country/StatPair";
import { EventTrajectories } from "@/components/charts/time";
import { formatChartValue } from "@/lib/charts";
import {
  getBacktestSnapshot,
  getBacktestStats,
  type BacktestSnapshotCase,
} from "@/lib/db/queries-backtest";
import { pulse } from "@/lib/content/site-state";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { Tag, type TagTone } from "@/components/editorial/Tag";
import { Notice } from "@/components/editorial/Notice";

// Cached for a day; the daily operations.refresh-pages job re-renders it
// after the day's imports (PLT-033).
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Civica Pulse Backtest Report (Beta)",
  description:
    "Archived diagnostic results from ten hand-curated Pulse scenarios. These results do not validate the current production ensemble.",
  alternates: {
    canonical:
      "https://civicaatlas.org/civica-index/methodology/pulse/backtest",
  },
};

const DIMENSION_LABELS: Record<string, string> = {
  democratic_quality: "Democratic Quality",
  rule_of_law: "Rule of Law",
  freedom_rights: "Rights & Freedoms",
  corruption_control: "Corruption Control",
  stability: "Stability",
};

const VERDICT_VARIANT: Record<
  string,
  TagTone
> = {
  pass: "success",
  partial: "warning",
  fail: "danger",
};

const VERDICT_LABEL: Record<string, string> = {
  pass: "Pass",
  partial: "Partial",
  fail: "Fail",
};

type Sample = { day: number; value: number };

/** Every measured dimension in the page's own order, each with its samples in time. */
function trajectoriesOf(run: NonNullable<BacktestSnapshotCase["latest"]>) {
  const samples = new Map<string, Sample[]>();
  for (const { dimension, dayOffset, delta } of run.trajectory) {
    samples.set(dimension, [...(samples.get(dimension) ?? []), { day: dayOffset, value: delta }]);
  }
  const known = Object.keys(DIMENSION_LABELS);
  return [...samples]
    .sort(([a], [b]) => known.indexOf(a) - known.indexOf(b))
    .map(([id, rows]) => ({ id, label: DIMENSION_LABELS[id] ?? id, samples: rows }));
}

const signed = (value: number) => formatChartValue(value, { digits: 1, signed: true });

/** What the drawing shows, said once: the dimension whose value went furthest, and when. */
function findingOf(rows: ReturnType<typeof trajectoriesOf>): string {
  const [first] = rows
    .flatMap(({ label, samples }) => samples.map((sample) => ({ label, ...sample })))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value) || a.day - b.day);
  if (!first || first.value === 0) return "No dimension moved in the archived run";
  return `${first.label} moved furthest, to ${signed(first.value)} on day ${formatChartValue(first.day, { signed: true })}`;
}

function CaseBody({ caseRow }: { caseRow: BacktestSnapshotCase }) {
  const rows = caseRow.latest ? trajectoriesOf(caseRow.latest) : [];
  return (
    <>
      <p>{caseRow.description}</p>
      {caseRow.latest && rows.length > 0 ? (
        <EventTrajectories
          headingLevel={4}
          title={findingOf(rows)}
          description="Diagnostic delta of each dimension, sampled every 30 days from −180 to +360 around the event. This is the earlier harness, not a current-production evaluation."
          event={formatPublicDate(caseRow.eventDate, "short")}
          rows={rows}
          range={[-15, 10]}
          threshold={1}
          window={{ from: -30, to: 90, label: "Verdict window, day −30 to +90" }}
          source={
            <>
              Archived Pulse backtest case, run {formatPublicDate(caseRow.latest.ranAt, "short")}. Raw backtest event
              evidence is not publicly redistributed; the table exposes only the derived samples drawn here.{" "}
              <a href="/licensing#rights-manifest">See source-rights policy.</a>
            </>
          }
          notes={<p>A dimension with no retained samples is not drawn and is not interpreted as a zero effect.</p>}
        />
      ) : null}
      <h4>Expected and computed</h4>
      <DataTable
        caption={`${caseRow.countryName}: what was expected and what the earlier harness computed`}
        captionHidden
        narrow="stack"
        rows={caseRow.expected.map((expected, i) => ({
          key: `${expected.dimension}-${i}`,
          expected,
          detail: caseRow.latest?.detail.find((d) => d.expected.dimension === expected.dimension),
        }))}
        rowKey={({ key }) => key}
        columns={[
          { id: "dimension", label: "Dimension", cell: ({ expected }) => DIMENSION_LABELS[expected.dimension] ?? expected.dimension },
          { id: "expected", label: "Expected", cell: ({ expected }) => `${expected.magnitude} ${expected.direction}` },
          { id: "peak", label: "Peak Δ", numeric: true, absent: "not_observed", cell: ({ detail }) => (detail ? formatChartValue(detail.peakDelta, { digits: 2, signed: true }) : null) },
          { id: "day", label: "Peak day", numeric: true, absent: "not_observed", cell: ({ detail }) => (detail ? formatChartValue(detail.peakDay, { signed: true }) : null) },
          { id: "met", label: "Threshold", absent: "not_observed", cell: ({ detail }) => (detail ? (detail.pass ? "Reached" : "Not reached") : null) },
          { id: "note", label: "Note", absent: "not_observed", cell: ({ detail }) => detail?.notes },
        ]}
      />
    </>
  );
}

const verdictOf = ({ latest }: BacktestSnapshotCase) =>
  latest ? <Tag tone={VERDICT_VARIANT[latest.verdict]}>Earlier harness: {VERDICT_LABEL[latest.verdict]}</Tag> : <Tag>Not yet run</Tag>;

export default async function BacktestReportPage() {
  let snapshot: BacktestSnapshotCase[] = [];
  let stats: Awaited<ReturnType<typeof getBacktestStats>> = {
    totalCases: 0,
    passCount: 0,
    partialCount: 0,
    failCount: 0,
    unrunCount: 0,
    lastRunAt: null,
  };

  try {
    [snapshot, stats] = await Promise.all([
      getBacktestSnapshot(),
      getBacktestStats(),
    ]);
  } catch (error) {
    // A failed read aborts the cached render (PLT-033); the credential-free
    // build keeps the methodology readable without Neon.
    rethrowDatabaseFailure(error);
  }

  const sidebarItems = [
    { id: "summary", label: "Summary" },
    { id: "verdict-thresholds", label: "Verdict thresholds" },
    ...snapshot.map((c, i) => ({ id: c.id, label: c.countryName, group: i === 0 ? "The cases" : undefined })),
    { id: "cite", label: "Cite this page", group: "The report" },
  ];

  return (
    <MethodologyLayout
      header={{
        title: "Pulse backtest report",
        breadcrumbs: [{ label: "Civica Index", href: "/civica-index" }, { label: "Methodology", href: "/civica-index/methodology" }, { label: "Pulse", href: "/civica-index/methodology/pulse" }, { label: "Backtest report" }],
        description: (
          <>
            An internal smoke-test archive over hand-curated historical scenarios. It is useful for regression
            debugging, not as evidence that the current production ensemble is accurate.
          </>
        ),
      }}
      facts={[
        ...(pulse.status === "beta" ? ["Beta"] : []),
        <>Last diagnostic run {stats.lastRunAt ? formatPublicDate(stats.lastRunAt, "short") : "(never)"}</>,
      ]}
      items={sidebarItems}
    >
      <Notice tone="warning">
        <strong>These are not current-runtime validation results.</strong>{" "}
        The displayed run predates the cross-vendor production ensemble and
        used an earlier single-model architecture. The scenarios are
        hand-curated rather than a representative, independently labelled
        sample. Their pass/partial/fail labels therefore do not establish
        accuracy, expert consensus, or readiness to graduate from Beta.
      </Notice>

      <section className="editorial-section" id="summary">
        <h2>Archived diagnostic summary</h2>
          <StatPairs>
            <StatPair label="Total cases" value={stats.totalCases} />
            <StatPair label="Earlier-harness pass" value={stats.passCount} />
            <StatPair label="Earlier-harness partial" value={stats.partialCount} />
            <StatPair label="Earlier-harness fail" value={stats.failCount} />
            <StatPair label="Not yet run" value={stats.unrunCount} />
          </StatPairs>
        </section>

      <section className="editorial-section" id="verdict-thresholds">
        <h2>Verdict thresholds</h2>
        <p>
          For each expected (dimension, direction) row, the case passes
          if the absolute peak |Δ| from day −30 through day +90
          (relative to the case&apos;s event date) reaches the magnitude
          threshold in the right direction. Magnitudes:
        </p>
        <ul>
          <li>
            <strong>Moderate</strong>: |Δ| ≥ 1.0
          </li>
          <li>
            <strong>Severe</strong>: |Δ| ≥ 3.0
          </li>
          <li>
            <strong>Catastrophic</strong>: |Δ| ≥ 5.0
          </li>
        </ul>
      </section>

      {snapshot.length > 0 ? (
          <section className="editorial-section">
            <h2>The cases</h2>
            {snapshot.map((c, i) => (
              <Disclosure
                key={c.id}
                open={i === 0}
                summary={
                  <h3 id={c.id}>
                    {c.countryName}, {formatPublicDate(c.eventDate, "long")}
                  </h3>
                }
                meta={verdictOf(c)}
              >
                <CaseBody caseRow={c} />
              </Disclosure>
            ))}
          </section>
        ) : null}

      <section className="editorial-section" id="cite">
        <CiteAccordion
          heading
          subject="Civica Atlas Methodology — Pulse backtest report (Beta)"
          pageTitle="Pulse backtest report"
          url="https://civicaatlas.org/civica-index/methodology/pulse/backtest"
          dataVintage={stats.lastRunAt ?? undefined}
        />
      </section>

      <nav
        className="editorial-footer-nav"
        aria-label="Backtest navigation"
      >
        <Link href="/civica-index/methodology/pulse">
          ← Pulse methodology
        </Link>
        <Link href="/civica-index/pulse-changelog">Pulse changelog</Link>
        <Link href="/civica-index/corrections">Corrections form</Link>
      </nav>
      </MethodologyLayout>
  );
}
