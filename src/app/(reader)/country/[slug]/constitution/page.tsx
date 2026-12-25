import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getJurisdictionBySlug } from "@/lib/db/queries-jurisdictions";
import { getConstitutionWithArticles } from "@/lib/db/queries-constitution";
import { ConstitutionReader } from "@/components/constitution/ConstitutionReader";
import { withOg } from "@/lib/og";
import {
  atlasSurfaceQueryValue,
  captureAtlasSurfaceQuery,
} from "@/lib/atlas/surface-query-state";
import { isCachedRenderFailure } from "@/lib/platform/cached-render";
import { constitutionReaderPath } from "@/lib/constitution/slugs";
import { Button } from "@/components/editorial/Button";
import "@/app/styles/routes/constitution.css";
import { EmptyState } from "@/components/editorial/Notice";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

// No paths render at build time. Each one renders on its first visit (or the
// nightly rebuild) and is then served from the page cache.
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [];
}

// Per-tab metadata. The shared layout's generateMetadata sets the Factbook
// title + /country/[slug] canonical (correct for the base tab); metadata
// exported from a page shallowly overrides the layout's for the keys it
// defines, so this tab self-canonicalizes to its own URL/title instead of
// pointing back at the Factbook tab.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const jurisdiction = await getJurisdictionBySlug(slug);
  if (!jurisdiction) return { title: "Country Not Found" };
  const title = `${jurisdiction.name} — Constitution, Full Text`;
  const description = `The full constitutional text of ${jurisdiction.name}, indexed article by article from the Constitute Project with topic cross-references and provenance.`;
  const url = `https://civicaatlas.org/country/${slug}/constitution`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: withOg({
      title: `${title} · Civica Atlas`,
      description,
      url,
      type: "website",
    }),
  };
}

// Constitution tab of the unified /country/[slug] page. The masthead, tab
// bar and AI drawer live in the shared layout. This page holds the country's
// own full text in the same reader as the Constitution Explorer, and the way
// to the Explorer, where its topics can be set beside other countries. A
// country without an ingested text gets an empty state that says so; the query
// keeps an outage distinct from a text Civica does not have.
export default async function CountryConstitutionTab({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const jurisdiction = await getJurisdictionBySlug(slug);
  if (!jurisdiction) notFound();

  // The country reader asks the query layer to preserve a database failure so
  // the rendered state cannot call an outage "not yet indexed".
  const [constitutionResult] = await Promise.all([
    // Each read aborts the cached render when it fails with a configured
    // database, so no degraded page is cached (PLT-033).
    captureAtlasSurfaceQuery(
      () => getConstitutionWithArticles(slug, { throwOnError: true }),
      { rethrow: isCachedRenderFailure },
    ),
  ]);
  const constitution = atlasSurfaceQueryValue(constitutionResult);

  // APR-D179: the date Civica last fetched THIS country's text from the
  // Constitute Project, not the source-wide sync time.
  const sourceRetrievedAt = constitution?.lastFetched ?? null;

  // ── Empty or unavailable state ───────────────────────────────────────
  if (!constitution) {
    const unavailable = constitutionResult.status === "unavailable";
    return (
      <section
        id="constitution"
        className="page"
        aria-labelledby="constitution-heading"
      >
        <h2 id="constitution-heading" className="constitution-heading">
          {unavailable ? "Temporarily unavailable" : "Not yet indexed"}
        </h2>
        <EmptyState
          title={
            unavailable
              ? `${jurisdiction.name}’s constitutional text could not be loaded right now.`
              : `Civica does not have the text of ${jurisdiction.name}’s constitution.`
          }
          action={
            <div className="actions">
              <Button arrow href="/constitution">
                Open the Constitution Explorer
              </Button>
              <Button variant="secondary" href={`/country/${slug}/civica-data`}>
                See its government and institutions
              </Button>
            </div>
          }
        >
          <p>
            {unavailable
              ? "This does not mean that there is no text. Please try again in a moment."
              : "Civica shows the texts that the Constitute Project supplies, and this one is not among them. That says nothing about whether the country has one."}
          </p>
        </EmptyState>
      </section>
    );
  }

  return (
    <section
      id="constitution"
      className="page"
      aria-labelledby="constitution-heading"
    >
      <div className="constitution-heading-row">
        <h2 id="constitution-heading" className="constitution-heading">
          Full constitutional text
        </h2>
        <Button variant="secondary" arrow href={constitutionReaderPath([slug], { view: "compare" })}>
          Compare it by topic
        </Button>
      </div>
      <ConstitutionReader
        constitution={constitution}
        sourceRetrievedAt={sourceRetrievedAt}
      />
    </section>
  );
}
