import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import {
  ComparedCountryBar,
  ComparedCountryNames,
  ConstitutionCountryBar,
} from "@/components/constitution/ConstitutionCountryBar";
import { ConstitutionExplorerShell } from "@/components/constitution/ConstitutionExplorerShell";
import { ConstitutionFooter } from "@/components/constitution/ConstitutionFooter";
import { ConstitutionNotOnFile } from "@/components/constitution/ConstitutionNotOnFile";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { Breadcrumbs } from "@/components/editorial/Breadcrumbs";
import { getTopicTaxonomy } from "@/lib/constitute/topics";
import { constitutionReaderPath } from "@/lib/constitution/slugs";
import { getConstitutionWithArticles } from "@/lib/db/queries-constitution";
import { getIndexedConstitutionCountries } from "@/lib/db/queries-constitution-index";
import { getJurisdictionRow } from "@/lib/db/queries-jurisdictions";
import { withOg } from "@/lib/og";
import { absoluteUrl } from "@/lib/site";
import "@/app/styles/routes/constitution.css";

// Served from the page cache. operations.refresh-pages rebuilds it only when
// that constitution, or the list of countries offered for comparison, changed
// (APR-D179). Compared countries (`?c=`) and the topic (`?topic=`)
// are read in the browser, so no query string reaches this render.
export const revalidate = 2592000;

// No paths render at build time. Each one renders on its first visit (or the
// nightly rebuild) and is then served from the page cache.
export async function generateStaticParams(): Promise<{ country: string }[]> {
  return [];
}

/** One read shared by the metadata and the page. */
const loadConstitution = cache((slug: string) =>
  getConstitutionWithArticles(slug, { throwOnError: true }),
);

type Props = { params: Promise<{ country: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { country: slug } = await params;
  const [country, constitution] = await Promise.all([
    getJurisdictionRow(slug),
    loadConstitution(slug),
  ]);
  if (!country) return { title: "Country Not Found" };
  if (!constitution) {
    return {
      title: `No constitution on file for ${country.name}`,
      description: `Civica has no full-text constitution for ${country.name}.`,
      robots: { index: false, follow: true },
    };
  }
  const title = `${country.name} constitution`;
  const url = absoluteUrl(constitutionReaderPath([slug]));
  return {
    title,
    description: `Read the constitution of ${country.name} in full and compare, topic by topic, how other countries handle the same constitutional question. Text from the Constitute Project.`,
    alternates: { canonical: url },
    openGraph: withOg({
      title: `${title} · Civica Atlas`,
      description: `Read and compare the constitution of ${country.name} in full, topic by topic.`,
      url,
    }),
  };
}

export default async function ConstitutionReaderPage({ params }: Props) {
  const { country: slug } = await params;
  const [country, constitution, indexed] = await Promise.all([
    getJurisdictionRow(slug),
    loadConstitution(slug),
    getIndexedConstitutionCountries({ throwOnError: true }),
  ]);
  if (!country) notFound();

  if (!constitution) {
    return (
      <ConstitutionNotOnFile
        countryName={country.name}
        indexedCount={indexed.length}
      />
    );
  }

  const countries = [...indexed].sort((a, b) => a.name.localeCompare(b.name));
  const { categories, leaves } = getTopicTaxonomy();

  return (
    <EditorialPage width="full">
      <header className="constitution-page-header">
        <Breadcrumbs items={[{ label: "Constitutions", href: "/constitution" }, { label: constitution.name }]} />
        <h1 className="editorial-page-title">
          {constitution.name}
          <span className="constitution-page-title-sub">
            <Suspense fallback={null}>
              <ComparedCountryNames primarySlug={slug} countries={countries} />
            </Suspense>
          </span>
        </h1>
        {/* Country management moved out of a dedicated pane into the header:
            one chip per selected country (first = "Reading") + an add-popover. */}
        <Suspense
          fallback={
            <ConstitutionCountryBar
              countries={countries}
              selectedSlugs={[slug]}
            />
          }
        >
          <ComparedCountryBar primarySlug={slug} countries={countries} />
        </Suspense>
      </header>

      {/* The date Civica last fetched THIS country's text, not the source-wide
          sync time (APR-D179). */}
      <ConstitutionExplorerShell
        primaryConstitution={constitution}
        indexedSlugs={countries.map((c) => c.slug)}
        sourceRetrievedAt={constitution.lastFetched}
        categories={categories}
        leaves={leaves}
      />

      <ConstitutionFooter />
    </EditorialPage>
  );
}
