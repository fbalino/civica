import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { CountryFlag } from "@/components/CountryFlag";
import { Banner } from "@/components/editorial/Banner";
import { Button } from "@/components/editorial/Button";
import { GovernanceEvidenceTable } from "@/components/governance-evidence/GovernanceEvidenceTable";
import { getCountrySourceDates } from "@/lib/db/queries-country-source-dates";
import { getGovernanceEvidence } from "@/lib/db/queries-governance-evidence";
import { getJurisdictionRow } from "@/lib/db/queries-jurisdictions";
import { withOg } from "@/lib/og";
import { absoluteUrl } from "@/lib/site";

// Served from the page cache. The page belongs to its country's page group,
// so operations.refresh-pages rebuilds it only when that country's data
// changed (APR-D179).
export const revalidate = 2592000;

// No paths render at build time. Each one renders on its first visit (or the
// nightly warm-up) and is then served from the page cache.
export async function generateStaticParams(): Promise<{ country: string }[]> {
  return [];
}

type Props = { params: Promise<{ country: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { country: slug } = await params;
  const country = await getJurisdictionRow(slug);
  if (!country) return { title: "Country Not Found" };
  const title = `${country.name} — Governance Evidence`;
  const description = `What established governance sources report for ${country.name}, on their native scales, with provenance, vintage, uncertainty, and missingness preserved.`;
  const url = absoluteUrl(`/governance-evidence/${country.slug}`);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: withOg({ title: `${title} · Civica Atlas`, description, url }),
  };
}

export default async function CountryGovernanceEvidencePage({ params }: Props) {
  const { country: slug } = await params;
  const evidence = await getGovernanceEvidence(slug);
  if (!evidence) notFound();
  // APR-D179: each source shows the date Civica last recorded this country's
  // rows from it, not the source-wide sync time.
  const sourceDates = await getCountrySourceDates(evidence.country.id);
  const rows = evidence.rows.map((row) => ({
    ...row,
    lastSyncAt: sourceDates.get(row.sourceId)?.toISOString() ?? null,
  }));

  return (
    <div className="editorial-tool-page">
      <span className="editorial-eyebrow">
        <Link href="/governance-evidence">Governance Evidence</Link> ·
        source-native view
      </span>
      <h1 className="editorial-tool-title">
        What the established sources report.
      </h1>
      <p className="editorial-tool-dek">
        Five published observations, kept on their own scales. Civica does not
        average them, grade the country, or resolve their disagreement.
      </p>
      <CountrySearchCombobox
        directoryScope="sovereign"
        placeholder={`Change country · ${evidence.country.name}`}
        ariaLabel="Choose a country"
        countryPathPrefix="/governance-evidence"
      />
      <section className="editorial-section" aria-labelledby="evidence-country">
        <div className="editorial-section-header">
          <span className="editorial-eyebrow">
            Reference year {evidence.year}
          </span>
          <h2 id="evidence-country">
            <CountryFlag iso2={evidence.country.iso2} size={28} />{" "}
            {evidence.country.name}
          </h2>
          <p>
            Release <code>{evidence.releaseId}</code>.{" "}
            {evidence.series.citationLabel}. Original publication cut:{" "}
            {evidence.series.originalPublicationCutAt ??
              "not retained. This release was assembled later from harmonized publisher series and is not an as-published 2024 snapshot"}
            .
          </p>
        </div>
        <Banner variant="info">
          These sources overlap in constructs and upstream evidence. The
          current 2024 observations were assembled in 2026 from harmonized
          publisher series. They do not show what Civica or each publisher
          reported in 2024.
        </Banner>
        <GovernanceEvidenceTable
          countryName={evidence.country.name}
          rows={rows}
        />
      </section>
      <nav className="editorial-footer-nav">
        <Button
          href={`/api/governance-evidence/${evidence.country.slug}`}
          variant="secondary"
        >
          Download rights-safe JSON
        </Button>
        <Link href="/governance-evidence">All countries</Link>
        <Link href="/licensing#reuse">Rights and reuse</Link>
        <Link href="/licensing#rights-manifest">Rights manifest</Link>
        <Link href="/civica-index/methodology">Index research methodology</Link>
      </nav>
    </div>
  );
}
