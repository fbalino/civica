import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/PageHeader";
import { getAllJurisdictions } from "@/lib/db/queries-jurisdictions";
import {
  REPORTABLE_ATLAS_ENTITY_TYPES,
  type ReportableAtlasEntityType,
} from "@/lib/corrections/data-error-report";
import { isAtlasCorrectionSchemaReady } from "@/lib/corrections/schema-readiness";
import { Notice } from "@/components/editorial/Notice";
import { ReportDataIssueForm } from "./ReportDataIssueForm";
import "@/app/styles/routes/forms.css";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Report a Data Issue",
  description:
    "Report a precise Civica Atlas entity, field, release, and source issue and receive an immediate intake receipt.",
  alternates: {
    canonical: "https://civicaatlas.org/report-data-issue",
  },
};

type SearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function bounded(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export default async function ReportDataIssuePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const requestedType = one(params.entityType);
  const entityType = (
    REPORTABLE_ATLAS_ENTITY_TYPES.includes(
      requestedType as ReportableAtlasEntityType,
    )
      ? requestedType
      : ""
  ) as ReportableAtlasEntityType | "";

  const [schemaReady, jurisdictionRows] = await Promise.all([
    isAtlasCorrectionSchemaReady(),
    getAllJurisdictions().catch(() => []),
  ]);
  const countries = jurisdictionRows.map((country) => ({
    slug: country.slug,
    name: country.name,
  }));
  const requestedCountry = bounded(one(params.country), 100);
  const countrySlug = countries.some(
    (country) => country.slug === requestedCountry,
  )
    ? requestedCountry
    : "";

  return (
    <>
      <PageHeader
        title="Report a data issue"
        breadcrumbs={[{ label: "Report a data issue" }]}
        description={
          <>
            Identify the entity, field, release, displayed source, and value you believe is wrong. A report opens a
            review record; it does not silently change released data.
          </>
        }
      />
      <div className="editorial-page form-page">
        <section className="form-page__main" aria-label="Report">
        {!schemaReady ? (
          <Notice tone="warning">
            Atlas data-error intake is temporarily unavailable while its
            append-only report schema is being activated. No form is shown and
            no report can be lost. Existing Index and Pulse reports remain
            available in the{" "}
            <Link href="/civica-index/corrections">corrections log</Link>.
          </Notice>
        ) : (
          <ReportDataIssueForm
            countries={countries}
            prefill={{
              countrySlug,
              entityType,
              entityId: bounded(one(params.entityId), 200),
              fieldPath: bounded(one(params.field), 200),
              releaseId: bounded(one(params.release), 200),
              sourceId: bounded(one(params.source), 200),
              sourceUrl: bounded(one(params.sourceUrl), 2_048),
              publishedValue: bounded(one(params.value), 2_000),
            }}
          />
        )}
      </section>
        <aside className="form-page__aside" aria-label="What happens to a report">
          <h2>What you get</h2>
          <p>An on-screen receipt acknowledges intake only.</p>
          <h2>What it changes</h2>
          <p>
            A correction is published only through a versioned change linked to the report; “resolved — corrected” cannot
            be recorded without that history.
          </p>
          <h2>Abuse checks</h2>
          <p>
            Reports are rate-limited through a non-reversible request-identity digest and a hidden bot trap.
          </p>
        </aside>
      </div>
    </>
  );
}
