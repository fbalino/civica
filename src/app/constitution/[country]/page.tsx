import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ConstitutionExplorer } from "@/components/constitution/ConstitutionExplorer";
import { ConstitutionFooter } from "@/components/constitution/ConstitutionFooter";
import { ConstitutionNotOnFile } from "@/components/constitution/ConstitutionNotOnFile";
import { ConstitutionReader } from "@/components/constitution/ConstitutionReader";
import { PageHeader } from "@/components/PageHeader";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { constitutionReaderPath } from "@/lib/constitution/slugs";
import { getConstitutionWithArticles } from "@/lib/db/queries-constitution";
import { getIndexedConstitutionCountries } from "@/lib/db/queries-constitution-index";
import { getJurisdictionRow } from "@/lib/db/queries-jurisdictions";
import { withOg } from "@/lib/og";
import { absoluteUrl } from "@/lib/site";
import { inSentence } from "@/lib/text/place-in-sentence";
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
  const title = `Constitution of ${inSentence(country.name)}`;
  const url = absoluteUrl(constitutionReaderPath([slug]));
  return {
    title,
    description: `Read the constitution of ${inSentence(country.name)} in full and compare, topic by topic, how other countries handle the same constitutional question. Text from the Constitute Project.`,
    alternates: { canonical: url },
    openGraph: withOg({
      title: `${title} · Civica Atlas`,
      description: `Read and compare the constitution of ${inSentence(country.name)} in full, topic by topic.`,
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
  const present = [...new Set(constitution.articles.flatMap(({ topics }) => topics))];

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Constitutions", href: "/constitution" }, { label: constitution.name }]}
        title={`Constitution of ${inSentence(constitution.name)}`}
        description="Read the constitution in full, or take one of its topics and see what other countries say about the same thing."
      />
      <EditorialPage width="full">
        <ConstitutionExplorer
          slug={slug}
          countries={countries}
          present={present}
          sourceRetrievedAt={constitution.lastFetched}
        >
          {/* The date is the day Civica last fetched THIS country's text, not
              the source-wide sync time (APR-D179). */}
          <ConstitutionReader
            constitution={constitution}
            sourceRetrievedAt={constitution.lastFetched}
          />
        </ConstitutionExplorer>
        <ConstitutionFooter />
      </EditorialPage>
    </>
  );
}
