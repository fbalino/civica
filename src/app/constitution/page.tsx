import type { Metadata } from "next";
import { EditorialPage } from "@/components/editorial/EditorialPage";
import { ConstitutionFooter } from "@/components/constitution/ConstitutionFooter";
import { ConstitutionHero } from "@/components/constitution/ConstitutionHero";
import { ConstitutionLanding } from "@/components/constitution/ConstitutionLanding";
import { getTopicTaxonomy } from "@/lib/constitute/topics";
import { getIndexedConstitutionCountries } from "@/lib/db/queries-constitution-index";
import { withOg } from "@/lib/og";
import { readOrCredentialFreeFallback } from "@/lib/platform/cached-render";
import "@/app/styles/routes/constitution.css";

// Served from the page cache; operations.refresh-pages rebuilds it nightly
// (APR-D179). Each constitution has its own cached page at /constitution/<slug>.
export const revalidate = 2592000;

const title = "Constitution Explorer";
const url = "https://civicaatlas.org/constitution";

export const metadata: Metadata = {
  title,
  description:
    "Read national constitutions in full and compare, topic by topic, how different countries handle the same constitutional question. Text from the Constitute Project.",
  alternates: { canonical: url },
  openGraph: withOg({
    title: `${title} · Civica Atlas`,
    description:
      "Read and compare the world's constitutions in full, topic by topic.",
    url,
  }),
};

/** A curated shortlist of recognizable, high-coverage topics for the landing. */
const FEATURED_TOPIC_KEYS = [
  "dignity",
  "hosterm",
  "em",
  "amend",
  "referen",
  "env",
  "relig",
  "eqgen",
];

export default async function ConstitutionPage() {
  const catalog = await readOrCredentialFreeFallback(
    () => getIndexedConstitutionCountries({ throwOnError: true }),
    () => null,
  );
  const countries = catalog ?? [];
  const { leaves } = getTopicTaxonomy();
  const featuredTopics = FEATURED_TOPIC_KEYS.flatMap((key) => {
    const leaf = leaves.find((l) => l.key === key);
    return leaf ? [{ key: leaf.key, label: leaf.label }] : [];
  });
  const defaultSlug =
    countries.find((c) => c.slug === "united-states")?.slug ??
    countries[0]?.slug ??
    "";

  return (
    <>
      <ConstitutionHero
        countries={countries.map(({ slug, name, iso2, iso3 }) => ({
          slug,
          name,
          iso2,
          iso3,
        }))}
      />
      <EditorialPage width="reference">
        <ConstitutionLanding
          countries={countries}
          featuredTopics={featuredTopics}
          defaultSlug={defaultSlug}
          catalogAvailable={catalog !== null}
        />
        <ConstitutionFooter />
      </EditorialPage>
    </>
  );
}
