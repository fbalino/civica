import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { readerNameColumn } from "@/lib/db/reader-name";
import { correctionLog, jurisdictions } from "@/lib/db/schema";
import { eq, desc } from "drizzle-orm";
import { CorrectionsForm } from "./CorrectionsForm";
import { Disclosure } from "@/components/editorial/Disclosure";
import { DataTable } from "@/components/editorial/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { disputeSla } from "@/lib/content/site-state";
import { formatPublicDate, withWrittenDates } from "@/lib/i18n/presentation";
import { reportDegradedRead } from "@/lib/platform/degraded-read";
import { Tag, type TagTone } from "@/components/editorial/Tag";
import { EmptyState } from "@/components/editorial/Notice";
import "@/app/styles/routes/forms.css";
import { Pagination } from "@/components/editorial/Pagination";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Corrections — Report a Civica Index Error",
  description: `Report an error in the research-beta Civica Index or an experimental Pulse event classification. Public submissions appear in the corrections log; the best-effort full-disposition target is ${disputeSla.fullDispositionDays} days.`,
  alternates: { canonical: "https://civicaatlas.org/civica-index/corrections" },
};

const CATEGORY_LABELS: Record<string, string> = {
  atlas_data_error: "Atlas data error",
  ci_data_error: "CI data error",
  ci_methodology: "CI methodology",
  pulse_misclassification: "Pulse misclassification",
  pulse_severity: "Pulse severity",
  pulse_false_positive: "Pulse false positive",
  pulse_missing_event: "Pulse missing event",
  pulse_duplicate: "Pulse duplicate",
  other: "Other",
};

const STATUS_META: Record<string, { label: string; variant: TagTone }> = {
  open: { label: "Open", variant: "warning" },
  in_review: { label: "In review", variant: "none" },
  resolved_corrected: { label: "Resolved — corrected", variant: "success" },
  resolved_no_change: { label: "Resolved — no change", variant: "none" },
  rejected: { label: "Rejected", variant: "danger" },
};

/** A log entry in full: its first words stand, and the rest opens in place. */
function LogText({ text: stored, lead }: { text: string; lead?: string | null }) {
  const text = withWrittenDates(stored);
  const cut = text.length > 220 ? text.lastIndexOf(" ", 200) : -1;
  return (
    <>
      {lead ? <span className="data-table__meta">{lead}</span> : null}
      {cut > 0 ? (
        <>
          {text.slice(0, cut)} …
          <Disclosure look="line" summary="Read the rest">
            {text.slice(cut + 1)}
          </Disclosure>
        </>
      ) : (
        text
      )}
    </>
  );
}

function formatDate(d: Date | string | null) {
  return d ? formatPublicDate(d, "long") : "—";
}

interface PageProps {
  searchParams: Promise<{ page?: string; submitted?: string }>;
}

export default async function CorrectionsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const page = Math.max(1, parseInt(params.page ?? "1", 10) || 1);
  const submitted = params.submitted === "1";
  const perPage = 20;
  const offset = (page - 1) * perPage;

  // Fetch countries for the form autocomplete
  let countries: { slug: string; name: string }[] = [];
  let logRows: {
    id: string;
    submittedAt: Date;
    category: string;
    countryName: string | null;
    description: string;
    status: string;
    disposition: string | null;
    resolvedAt: Date | null;
  }[] = [];
  let totalCount = 0;

  try {
    // Minimal join: jurisdictions only for name display
    const rawCountries = await db
      .select({ slug: jurisdictions.slug, name: readerNameColumn })
      .from(jurisdictions)
      .orderBy(readerNameColumn);
    countries = rawCountries;

    // Public log — exclude private rows
    const allPublic = await db
      .select({
        id: correctionLog.id,
        submittedAt: correctionLog.submittedAt,
        category: correctionLog.category,
        description: correctionLog.description,
        status: correctionLog.status,
        disposition: correctionLog.disposition,
        resolvedAt: correctionLog.resolvedAt,
        countryId: correctionLog.countryId,
      })
      .from(correctionLog)
      .where(eq(correctionLog.isPublic, true))
      .orderBy(desc(correctionLog.submittedAt));

    totalCount = allPublic.length;
    const pageRows = allPublic.slice(offset, offset + perPage);

    // Resolve country names
    const countryIds = [...new Set(pageRows.map((r) => r.countryId).filter(Boolean))] as string[];
    const countryMap = new Map<string, string>();
    if (countryIds.length > 0) {
      for (const id of countryIds) {
        const jRows = await db
          .select({ id: jurisdictions.id, name: readerNameColumn })
          .from(jurisdictions)
          .where(eq(jurisdictions.id, id))
          .limit(1);
        if (jRows.length > 0) countryMap.set(jRows[0].id, jRows[0].name);
      }
    }

    logRows = pageRows.map((r) => ({
      ...r,
      countryName: r.countryId ? (countryMap.get(r.countryId) ?? null) : null,
    }));
  } catch {
    await reportDegradedRead("civica-index/corrections");
  }

  const totalPages = Math.ceil(totalCount / perPage);

  return (
    <>
      <PageHeader
        title="Corrections"
        breadcrumbs={[{ label: "Civica Index", href: "/civica-index" }, { label: "Corrections" }]}
        description={
          <>
            Every score in the Civica Index traces to a public data source. If you believe a value is wrong, a
            methodology decision is flawed, or a Pulse event has been misclassified, you can dispute it here.
          </>
        }
      />
      <div className="editorial-page">
      <div className="form-page">
        <section className="form-page__main">
          <h2>Submit a correction</h2>
          <CorrectionsForm countries={countries} submitted={submitted} />
        </section>
        <aside className="form-page__aside" aria-label="What corrections are for">
          <h2>What corrections are for</h2>
          <ul>
            <li><strong>CI data errors</strong> — a source value was ingested incorrectly, or the underlying dataset has been revised.</li>
            <li><strong>CI methodology disagreements</strong> — you believe a dimension weight, normalization choice, or composite formula is wrong.</li>
            <li><strong>Pulse event issues</strong> — an event was misclassified, its severity value is too high or low, it does not belong in the Pulse ledger, it is a duplicate, or a significant event is missing entirely.</li>
          </ul>
          <h2>Who may submit</h2>
          <p>
            Governments, researchers, NGOs, journalists, and any affected party may submit.
            You do not need to provide your name or email.
          </p>
          <h2>An Atlas fact</h2>
          <p>
            For an Atlas fact or entity, use the{" "}
            <Link href="/report-data-issue">precise data-report form</Link> so
            the entity, field, release, source, and published value are retained
            separately.
          </p>
          <h2>Where it goes</h2>
          <p>
            Submissions enter Civica&rsquo;s review queue. Public submissions
            appear in the log below; privacy-requested submissions do not.
          </p>
        </aside>
      </div>

      {/* Public log */}
      <section className="editorial-section">
        <h2>Public corrections log</h2>
        <p>
          Every public submission is listed here, newest first. Submissions where
          the submitter requested privacy are omitted. Contact details are never displayed.
        </p>

        {logRows.length === 0 ? (
          <EmptyState title="No public corrections yet.">
            <p>Be the first.</p>
          </EmptyState>
        ) : (
          <>
            <DataTable
              caption="Public corrections, newest first"
              captionHidden
              narrow="stack"
              rows={logRows}
              rowKey={(row) => row.id}
              columns={[
                { id: "date", label: "Submitted", cell: (row) => formatDate(row.submittedAt) },
                {
                  id: "about",
                  label: "About",
                  cell: (row) => [CATEGORY_LABELS[row.category] ?? row.category, row.countryName].filter(Boolean).join(", "),
                },
                { id: "report", label: "Report", cell: (row) => <LogText text={row.description} /> },
                {
                  id: "response",
                  label: "Civica response",
                  cell: (row) =>
                    row.disposition ? <LogText text={row.disposition} lead={row.resolvedAt ? formatDate(row.resolvedAt) : null} /> : "No response yet",
                },
                {
                  id: "status",
                  label: "Status",
                  cell: (row) => <Tag tone={STATUS_META[row.status]?.variant ?? "none"}>{STATUS_META[row.status]?.label ?? row.status}</Tag>,
                },
              ]}
            />

            <Pagination page={page} pageCount={totalPages} hrefFor={(to) => `/civica-index/corrections?page=${to}`} />
          </>
        )}

        <p>
          Best-effort targets: initial review in{" "}
          <strong>{disputeSla.initialResponseDays} days</strong>, full
          disposition in{" "}
          <strong>{disputeSla.fullDispositionDays} days</strong>. These are
          calendar-day targets, not guaranteed response windows. This form
          and log operate under Civica&rsquo;s{" "}
          <Link href="/policies#corrections">corrections policy</Link>{" "}
          (severity classes, response targets, and disposition types) and{" "}
          <Link href="/policies#data-api-corrections">
            data &amp; API correction policy
          </Link>
          .
        </p>
      </section>
      </div>
    </>
  );
}
