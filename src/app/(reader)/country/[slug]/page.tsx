import { notFound } from "next/navigation";
import { getFactbookSections } from "@/lib/db/queries-factbook";
import { getJurisdictionBySlug } from "@/lib/db/queries-jurisdictions";
import { getAllSources } from "@/lib/db/queries-sources";
import { reconciliation } from "@/lib/content/site-state";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { sectionDataHasNormalizableGeographicName } from "@/lib/data/geographic-name-normalization";
import {
  getCanonicalFactsForJurisdiction,
  getDistinctActiveSourcesForJurisdiction,
  FACTBOOK_RECONCILIATION_META,
} from "@/lib/factbook/reconcile/api";
import { Almanac } from "@/components/almanac/Almanac";
import { SourceDot } from "@/components/SourceDot";
import { ALMANAC_FACT_KEYS } from "@/lib/almanac/reconcile";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { captureAtlasSurfaceQuery } from "@/lib/atlas/surface-query-state";
import { fallbackWithoutDatabase, isCachedRenderFailure } from "@/lib/platform/cached-render";
import {
  getCountrySourceDates,
  withCountrySourceDates,
} from "@/lib/db/queries-country-source-dates";
import { Notice, Note } from "@/components/editorial/Notice";
import "@/app/styles/routes/factbook.css";

// Cached for a day; the daily operations.refresh-pages job re-renders it
// after the day's imports (PLT-033).
export const revalidate = 2592000;

// No paths render at build time. Each one renders on its first visit (or the
// nightly rebuild) and is then served from the page cache.
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [];
}

const FACTBOOK_RETRIEVED_AT = CIA_FACTBOOK_RETRIEVED_AT;

interface PageSource {
  id: string;
  name: string;
  /** The day Civica last retrieved this country's own rows from it (APR-D179). */
  date: string;
}

/**
 * The Factbook tab of a country: everything the CIA World Factbook prints about
 * it, with the figures Civica reconciles between publishers in their place.
 * The masthead and the tabs live in the shared layout; Civica's own governance
 * sections are on the Civica Data tab.
 */
export default async function CountryFactbookTab({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const jurisdiction = await getJurisdictionBySlug(slug);
  if (!jurisdiction) notFound();

  const [
    sectionsResult,
    facts,
    citeSources,
    allSources,
    countrySourceDates,
  ] =
    await Promise.all([
      // Every read below aborts the cached render when it fails with a
      // configured database, so no degraded page is cached (PLT-033).
      captureAtlasSurfaceQuery(() => getFactbookSections(jurisdiction.id), {
        rethrow: isCachedRenderFailure,
      }),
      // One read of the resolver for every value the Almanac may show.
      getCanonicalFactsForJurisdiction(jurisdiction.id, [...ALMANAC_FACT_KEYS]).catch(
        fallbackWithoutDatabase(
          () => ({}) as Record<string, import("@/lib/factbook/reconcile/types").ResolverOutput>,
        ),
      ),
      // Per-country distinct active sources for the page-bottom
      // <CiteAccordion>.
      getDistinctActiveSourcesForJurisdiction(jurisdiction.id).catch(
        fallbackWithoutDatabase(() => [] as Array<{ id: string; name: string }>),
      ),
      // The sources table, for the list at the end of the page.
      getAllSources().catch(
        fallbackWithoutDatabase(
          () => [] as Awaited<ReturnType<typeof getAllSources>>,
        ),
      ),
      // This country's own latest retrieval per source (APR-D179).
      getCountrySourceDates(jurisdiction.id).catch(
        fallbackWithoutDatabase(() => new Map<string, Date>()),
      ),
    ]);

  const sections =
    sectionsResult.status === "available" ? sectionsResult.value : [];

  const stored = Object.fromEntries(sections.map(({ sectionName, sectionData }) => [sectionName, sectionData]));
  const renamesGulf = sectionDataHasNormalizableGeographicName(stored.geography);

  // Every publisher that wrote an active row for this country, and the
  // Factbook itself, whose text needs no fact row.
  const synced = new Map(withCountrySourceDates(allSources, countrySourceDates).map(({ id, lastSyncAt }) => [id, lastSyncAt]));
  const named = citeSources.some(({ id }) => id === "cia_factbook") ? citeSources : [...citeSources, { id: "cia_factbook", name: "CIA World Factbook" }];
  const sources: PageSource[] = named.map(({ id, name }) => ({
    id,
    name,
    date: synced.get(id)?.toISOString().slice(0, 10) ?? (id === "cia_factbook" ? FACTBOOK_RETRIEVED_AT : "Not yet synced"),
  }));

  return (
    <div className="page country-factbook">
      <h2 id="factbook">What the Factbook says</h2>
      {sectionsResult.status === "unavailable" ? (
        <Notice tone="warning">
          Factbook sections are temporarily unavailable. This is a loading
          error, not a zero-data state for {jurisdiction.name}.
        </Notice>
      ) : (
        <Almanac
          place={jurisdiction.name}
          sections={stored}
          facts={facts}
          retrievedAt={FACTBOOK_RETRIEVED_AT}
          remarks={{
            // The stored text is left as the CIA wrote it; the page says which name it uses instead.
            geography: renamesGulf ? (
              <Note>
                <strong>Naming:</strong> Civica uses &ldquo;Gulf of Mexico,&rdquo; the name recognized by the
                International Hydrographic Organization and the United Nations. The source data (CIA World Factbook)
                adopted &ldquo;Gulf of America&rdquo; following a U.S. executive order in January 2025.
              </Note>
            ) : null,
          }}
        />
      )}

      <section id="sources" className="editorial-section" aria-labelledby="sources-heading">
        <h2 id="sources-heading">Sources on this page</h2>
        <p>The date is the day Civica last read this country&rsquo;s own records from each source.</p>
        <ul className="country-sources">
          {sources.map(({ id, name, date }) => (
            <li key={id}>
              <span>
                {name}
                <SourceDot source={id} retrievedAt={date} />
              </span>
              <span>{date}</span>
            </li>
          ))}
        </ul>
      </section>

      <section id="cite" className="editorial-section" aria-labelledby="cite-heading">
        <h2 id="cite-heading">Cite this page</h2>
        <CiteAccordion
          subject={`Civica Atlas — ${jurisdiction.name} — vintage ${
            FACTBOOK_RECONCILIATION_META.vintage.split("vintage ")[1] ?? ""
          }`}
          pageTitle={`${jurisdiction.name} factbook`}
          url={`https://civicaatlas.org/country/${slug}`}
          downloadSlug={slug}
          dataVintage={reconciliation.firstVintageCutDate}
          sourceNames={citeSources.map((s) => s.name)}
        />
      </section>
    </div>
  );
}
