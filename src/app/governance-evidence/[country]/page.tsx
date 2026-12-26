import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IntentLink } from "@/components/IntentLink";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/editorial/Button";
import { Disclosure } from "@/components/editorial/Disclosure";
import { FigureSection } from "@/components/editorial/FigureSection";
import { InfoNote } from "@/components/sources/InfoNote";
import { EvidenceCurve } from "@/components/governance-evidence/EvidenceCurve";
import { GovernanceEvidenceTable } from "@/components/governance-evidence/GovernanceEvidenceTable";
import { getCountrySourceDates } from "@/lib/db/queries-country-source-dates";
import { getGovernanceEvidence, getGovernanceEvidenceCountries } from "@/lib/db/queries-governance-evidence";
import { getGovernanceEvidenceWorld } from "@/lib/db/queries-governance-evidence-world";
import { getJurisdictionRow } from "@/lib/db/queries-jurisdictions";
import { EVIDENCE_MEASURES, heldInWords } from "@/lib/governance-evidence/measures";
import { withOg } from "@/lib/og";
import { absoluteUrl } from "@/lib/site";
import { Note } from "@/components/editorial/Notice";
import "@/app/styles/routes/governance-evidence.css";

// Served from the page cache. The page belongs to its country's page group,
// so operations.refresh-pages rebuilds it only when that country's data
// changed (APR-D179).
export const revalidate = 2592000;

// No paths render at build time. Each one renders on its first visit (or the
// nightly rebuild) and is then served from the page cache.
export async function generateStaticParams(): Promise<{ country: string }[]> {
  return [];
}

type Props = { params: Promise<{ country: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { country: slug } = await params;
  const country = await getJurisdictionRow(slug);
  if (!country) return { title: "Country not found" };
  const title = `${country.name}: governance evidence`;
  const description = `What established publishers report on how ${country.name} is governed, each on its own scale, with sources.`;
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
  const [sourceDates, world, states] = await Promise.all([
    getCountrySourceDates(evidence.country.id),
    getGovernanceEvidenceWorld(),
    getGovernanceEvidenceCountries(),
  ]);
  const rows = evidence.rows.map((row) => ({
    ...row,
    lastSyncAt: sourceDates.get(row.sourceId)?.toISOString() ?? null,
  }));

  const editionOf = new Map(rows.map((row) => [`${row.sourceId}:${row.indicatorId}`, row]));
  const { country, year, releaseId, series } = evidence;
  const held = heldInWords(country.name, year, rows);

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Governance evidence", href: "/governance-evidence" },
          { label: country.name },
        ]}
        title={held.title}
        description={
          <>
            {held.figures} Civica does not average
            them or grade the country.
          </>
        }
      >
        <CountrySearchCombobox
          directoryScope="sovereign"
          placeholder="Change country"
          ariaLabel="Choose another country"
          countryPathPrefix="/governance-evidence"
        />
      </PageHeader>

      <div className="page evidence-figures">
        {EVIDENCE_MEASURES.map((measure, index) => {
          const row = editionOf.get(measure.id);
          return (
            <EvidenceCurve
              key={measure.id}
              opens={index === 0}
              measure={measure}
              country={country}
              row={row}
              retrievedAt={row?.lastSyncAt ?? null}
              world={world[measure.id] ?? []}
              states={states.length}
              year={year}
              worldHref={`/governance-evidence#${measure.slug}`}
            />
          );
        })}

        <FigureSection
          headingLevel={2}
          title={
            <>
              About these figures{" "}
              <InfoNote label="About this release">
                <p>
                  The sources use some of the same raw evidence, so agreement between
                  them is not independent confirmation.
                </p>
                <p>
                  Original publication cut:{" "}
                  {series.originalPublicationCutAt ??
                    "not retained. This release was assembled later from harmonized publisher series and is not an as-published 2024 snapshot"}
                  .
                </p>
              </InfoNote>
            </>
          }
        >
          <Disclosure summary="All figures, units, editions and terms">
            <GovernanceEvidenceTable countryName={country.name} rows={rows} />
            <Note>
              {rows.some((row) => row.seriesType === "harmonized_backcast") ? "A harmonized backcast is assembled later from publishers’ series for earlier years, so it was not published in this form at the time. " : null}
              To cite this edition: {series.citationLabel}. Release{" "}
              <code>{releaseId}</code>.
            </Note>
          </Disclosure>
          <div>
            <Button href={`/api/governance-evidence/${country.slug}`} variant="secondary">
              Download the reusable figures
            </Button>
          </div>
        </FigureSection>

        <nav className="editorial-footer-nav" aria-label="Where to go next">
          <IntentLink href={`/country/${country.slug}`}>{country.name}</IntentLink>
          <Link href="/governance-evidence">All countries</Link>
          <Link href="/governance-change">Change over time</Link>
          <Link href="/licensing#reuse">Rights and reuse</Link>
          <Link href="/licensing#rights-manifest">Rights manifest</Link>
          <Link href="/civica-index/methodology">Index research methodology</Link>
        </nav>
      </div>
    </>
  );
}
