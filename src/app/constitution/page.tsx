import type { Metadata } from "next";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { ConstitutionFooter } from "@/components/constitution/ConstitutionFooter";
import { ConstitutionLanding } from "@/components/constitution/ConstitutionLanding";
import { ConstitutionSearchForm } from "@/components/constitution/ConstitutionSearchForm";
import { Notice } from "@/components/editorial/Notice";
import { PageHeader } from "@/components/PageHeader";
import { getIndexedConstitutionCountries } from "@/lib/db/queries-constitution-index";
import { getAllSources } from "@/lib/db/queries-sources";
import { getTopicStarts } from "@/lib/db/queries-constitution";
import { FEATURED_TOPICS } from "@/lib/constitution/featured-topics";
import { withOg } from "@/lib/og";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import "@/app/styles/routes/constitution.css";

// Served from the page cache; operations.refresh-pages rebuilds it nightly
// (APR-D179). Each constitution has its own cached page at /constitution/<slug>.
export const revalidate = 2592000;

const title = "Constitutions";
const url = "https://civicaatlas.org/constitution";

export const metadata: Metadata = {
  title,
  description:
    "Read national constitutions in full and compare them topic by topic. Text from the Constitute Project.",
  alternates: { canonical: url },
  openGraph: withOg({
    title: `${title} · Civica Atlas`,
    description:
      "Read the world’s constitutions in full and compare them by topic.",
    url,
  }),
};

export default async function ConstitutionPage() {
  const catalog = await readOrCredentialFreeFallback(
    () => getIndexedConstitutionCountries({ throwOnError: true }),
    () => null,
  );
  const sources = await readOrCredentialFreeFallback(() => getAllSources(), () => []);
  const starts = await readOrCredentialFreeFallback(
    () => getTopicStarts(FEATURED_TOPICS),
    () => new Map(),
  );
  const countries = catalog ?? [];

  return (
    <>
      <PageHeader
        titleId="constitution-hero-title"
        title="Constitutions"
        display
        description={
          <>
            {catalog === null ? "National constitutions" : <span>{countries.length} national constitutions</span>}{" "}
            in full and in English, from the Constitute Project, an online collection produced by the Comparative Constitutions Project. Search them,
            compare them by topic, or <a href="#countries">open one country&rsquo;s</a>.
          </>
        }
      >
        <ConstitutionSearchForm />
      </PageHeader>
      <EditorialPage width="full">
        {catalog === null ? (
          <Notice tone="warning">
            The list of constitutions is temporarily unavailable. This does not
            mean that there are none.
          </Notice>
        ) : (
          <ConstitutionLanding
            countries={countries}
            starts={starts}
            sourceRetrievedAt={sources.find(({ id }) => id === "constitute_project")?.lastSyncAt ?? null}
          />
        )}
        <ConstitutionFooter />
      </EditorialPage>
    </>
  );
}
