import type { Metadata } from "next";
import Link from "next/link";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import { Disclosure } from "@/components/editorial/Disclosure";
import type { ReaderSidebarItem } from "@/components/editorial/ReaderSidebar";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { MarkdownContent } from "@/components/content/MarkdownContent";
import { SourceSteps } from "@/components/sources/SourceSteps";
import { DataTable } from "@/components/editorial/DataTable";
import { STEPS_IN_BRIEF } from "@/lib/factbook/reconcile/reader-language";
import { APPROACH_EXAMPLE } from "@/lib/factbook/reconcile/approach-example";
import { formatPublicNumber } from "@/lib/i18n/presentation";
import { getSiteStats, type SiteStats } from "@/lib/content/site-stats";
import {
  tier1Publishers,
  nsoWave1,
  pulse,
  civicaIndex,
  adoptedResolutionCount,
  reconciliation,
} from "@/lib/content/site-state";
import { PROVENANCE_COVERAGE_SUMMARY } from "@/lib/claims/provenance-coverage";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "How We Approach Data — Sources & Reconciliation",
  description:
    "Why Civica compares several publishers, how it chooses one figure, and what that looks like on a country page.",
  alternates: {
    canonical: "https://civicaatlas.org/methodology/approach",
  },
};

const SIDEBAR_ITEMS: ReaderSidebarItem[] = [
  { id: "problem", label: "Several sources" },
  { id: "multi-source", label: "Where figures come from" },
  { id: "disagree", label: "Choosing a figure" },
  { id: "reader-pages", label: "On a country page" },
  { id: "beta", label: "Beta" },
  { id: "rolling-out", label: "Still missing" },
  { id: "dig-deeper", label: "Read further" },
  { id: "contact", label: "Report a mistake" },
  { id: "cite", label: "Cite this page" },
];

export default async function ApproachPage() {
  // Soft-fail: page should still render if the DB is unreachable, with
  // generic prose in place of live counts. Mirrors the canonical
  // pattern set by this page pre-Phase-5; the only change is that the
  // prose now lives in `content/data-approach.md` and renders through
  // <MarkdownContent> instead of inline JSX. Per
  // ~/civica/plan/content-templating-audit-v1.md (Phase 2 proof
  // migration).
  let stats: SiteStats | null = null;
  try {
    stats = await getSiteStats();
  } catch (error) {
    // With a configured database a failed read aborts the cached render so
    // the last good page stays served (PLT-033).
    rethrowDatabaseFailure(error);
    stats = null;
  }

  // Pre-computed helpers materialised at the call site (Phase 5
  // design §3.2 — filter chains + conjunction logic don't belong in
  // template syntax). Keys must match the validator's per-file
  // allowlist in scripts/validate-content-templates.ts.
  const tier1Shipped = tier1Publishers.filter((p) => p.shipped);
  const nsoActive = nsoWave1.filter((n) => n.status === "in-progress");
  const ctx = {
    tier1ShippedCount: tier1Shipped.length,
    tier1ShippedShortNamesProse: tier1Shipped
      .map((p) => p.shortName)
      .join(", "),
    nsoActiveCount: nsoActive.length,
    nsoActiveCountWord: nsoActive.length,
    nsoActiveNamesProse: nsoActive.map((n) => n.name).join(", "),
    provenanceCoverageTotal: PROVENANCE_COVERAGE_SUMMARY.total,
    provenanceCoverageComplete: PROVENANCE_COVERAGE_SUMMARY.complete,
    provenanceCoveragePercent: PROVENANCE_COVERAGE_SUMMARY.percent,
    provenanceCoverageCompleteLabels:
      PROVENANCE_COVERAGE_SUMMARY.completeLabels,
    provenanceCoverageExceptions:
      PROVENANCE_COVERAGE_SUMMARY.exceptionSummary,
  };

  // Narrowed `state` surface — the markdown only needs these slices,
  // and explicitly listing them at the call site makes the page's
  // template surface easy to grep.
  const state = {
    civicaIndex,
    pulse,
    adoptedResolutionCount,
    reconciliation,
  };

  const prose = (slice: { from?: string; to?: string }) => (
    <MarkdownContent
      file="content/data-approach.md"
      stats={stats as unknown as Record<string, unknown> | null}
      state={state as unknown as Record<string, unknown>}
      ctx={ctx}
      slice={slice}
    />
  );

  return (
    <MethodologyLayout
      header={{
        title: "How we approach data",
        breadcrumbs: [{ label: "Methodology", href: "/methodology" }, { label: "Our approach" }],
        description: (
          <>
            Why Civica compares several publishers, how it chooses one figure, and what that looks like on a
            country page. The full specifications are listed on the <Link href="/methodology">methodology page</Link>.
          </>
        ),
      }}
      items={SIDEBAR_ITEMS}
    >
      {/* The prose lives in content/data-approach.md. The worked example's
          records and six steps sit between "How one figure is chosen" and
          what the steps leave to a person. */}
        <section className="editorial-section">
          {prose({ to: "disagree-rules" })}
          <DataTable
            caption="Records of Argentina’s population"
            narrow="stack"
            rows={APPROACH_EXAMPLE.records}
            rowKey={({ sourceId }) => sourceId}
            columns={[
              { id: "publisher", label: "Publisher", cell: ({ publisher }) => publisher },
              { id: "value", label: "People", numeric: true, cell: ({ value }) => formatPublicNumber(value) },
              { id: "year", label: "Year as printed", cell: ({ printed }) => printed },
            ]}
          />
          <SourceSteps
            steps={STEPS_IN_BRIEF.map((step) => ({ ...step, here: `Here: ${APPROACH_EXAMPLE.steps[step.code]}` }))}
          />
          {prose({ from: "disagree-rules", to: "compact-coverage" })}
          <Disclosure summary="Source details on small summaries">
            {prose({ from: "compact-coverage", to: "beta" })}
          </Disclosure>
          {prose({ from: "beta" })}
        </section>

        <section
          id="cite"
          className="editorial-section"
        >
          <CiteAccordion
          heading
            subject="Civica Atlas Methodology — How we approach data"
            pageTitle="How we approach data"
            url="https://civicaatlas.org/methodology/approach"
            dataVintage={civicaIndex.lastRevisionIso}
          />
        </section>
      </MethodologyLayout>
  );
}
