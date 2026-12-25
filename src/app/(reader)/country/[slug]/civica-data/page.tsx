import { notFound } from "next/navigation";
import { getBillsForJurisdiction } from "@/lib/db/queries-bills";
import { getConditionsForJurisdictions } from "@/lib/db/queries-conditions";
import {
  getGovernmentStructure,
  getLeaderTimeline,
} from "@/lib/db/queries-government";
import { getIndicatorHistoryForCountry } from "@/lib/db/queries-indicators";
import { getJurisdictionBySlug } from "@/lib/db/queries-jurisdictions";
import { getAllSources } from "@/lib/db/queries-sources";
import { getCountryOrganizationsData } from "@/lib/db/queries-organizations";
import {
  getCountrySourceDates,
  withCountrySourceDates,
} from "@/lib/db/queries-country-source-dates";
import { getScoresForJurisdiction } from "@/lib/db/queries-scores";
import { isCiReleaseConsistencyError } from "@/lib/ci/release-selection";
import { getGovernanceEvidence } from "@/lib/db/queries-governance-evidence";
import { FactbookGovOrgChart } from "@/components/factbook/FactbookGovOrgChart";
import { FactbookSidebar } from "@/components/factbook/FactbookSidebar";
import { buildOrgChartFromGovernmentStructure } from "@/lib/factbook/gov-org-chart";
import { FactbookLegislature } from "@/components/factbook/FactbookLegislature";
import { FactbookLeaders } from "@/components/factbook/FactbookLeaders";
import { FactbookBills } from "@/components/factbook/FactbookBills";
import { FactbookOrganizations } from "@/components/factbook/FactbookOrganizations";
import { ScoresAndRankings } from "@/components/scores/ScoresAndRankings";
import { GovernanceEvidenceTable } from "@/components/governance-evidence/GovernanceEvidenceTable";
import { Banner } from "@/components/editorial/Banner";
import {
  CivicaDataSections,
  type CivicaDataSectionItem,
} from "@/components/country/CivicaDataSections";
import { CountryJumpSearch } from "@/components/country/CountryJumpSearch";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { SourceDot } from "@/components/SourceDot";
import { sourceLabel } from "@/lib/data/sources";
import { CountryTrendSection } from "@/components/ci/CountryTrendSection";
import { CivicaConditionsPanel } from "@/components/conditions/CivicaConditionsPanel";
import {
  CountryEvidenceCoverage,
  COUNTRY_EVIDENCE_SUPPORTED_FACT_KEYS,
} from "@/components/provenance/CountryEvidenceCoverage";
import { getCanonicalFactsForJurisdiction } from "@/lib/factbook/reconcile/api";
import { withOg } from "@/lib/og";
import {
  atlasSurfaceQueryValue,
  captureAtlasSurfaceQuery,
} from "@/lib/atlas/surface-query-state";
import type { Metadata } from "next";
import {
  databaseFailureAbortsRender,
  fallbackWithoutDatabase,
  isCachedRenderFailure,
} from "@/lib/platform/cached-render";
import "@/app/styles/routes/civica-data.css";
import "@/app/styles/routes/organizations.css";
import "@/components/conditions/conditions-country.css";

// Cached for a day; the daily operations.refresh-pages job re-renders it
// after the day's imports (PLT-033).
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
  // A database failure throws (PLT-026) so a cached page never records a
  // "not found" title for a real country.
  const jurisdiction = await getJurisdictionBySlug(slug);
  if (!jurisdiction) return { title: "Country Not Found" };
  const title = `${jurisdiction.name} — Governance Evidence & Country Data`;
  const description = `Evidence coverage, source-native governance observations, indicator history, government structure, legislature, leaders, bills, and international memberships for ${jurisdiction.name}.`;
  const url = `https://civicaatlas.org/country/${slug}/civica-data`;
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

// Civica Data tab of the unified /country/[slug] page. This is the Civica
// value-add layer — the governance sections that overlay (rather than
// reproduce) the CIA Factbook prose:
//   1. Evidence coverage — properties of Civica's evidence, never the country.
//   2. Governance evidence — source-native publisher observations.
//   3. Indicator history — longitudinal publisher-native observations.
//   4. Civica Conditions — versioned, source-native material indicators.
//   5. Government      — the "How power is organised" org chart.
//   6. Legislature     — chamber / hemicycle.
//   7. Leaders         — current officeholder timeline.
//   8. Bills           — recent legislative actions.
//   9. Organizations   — international memberships footprint.
//  10. Rankings        — the two publisher measures held in the frozen Index
//                         release (V-Dem's own figure; Freedom House status).
//
// LAYOUT: a factbook-style stacked scroll (<CivicaDataSections>). Every visible
// section renders one after another in a single scroll column — nothing hidden,
// all of it in the DOM and on screen. A sticky left nav is
// scroll-spy anchor navigation: the active entry follows the scroll, and a click
// smooth-scrolls to that section. Each section opens with a numbered chapter
// header, then its body, then a compact "Sources" provenance strip. Every
// documented section stays in the navigation: an unavailable query and a
// successful empty result render distinct visible states rather than causing a
// section to disappear.
// The masthead, tab bar, reconciliation notice, and AI drawer live in the shared
// layout. The "jump to country" search + its sticky-bar handoff render here via
// <CountryJumpSearch> — a normal-flow field above the left sidebar that scrolls away,
// so the sticky bar never shows alongside it.

type SectionId =
  | "evidence-coverage"
  | "governance-evidence"
  | "longitudinal"
  | "conditions"
  | "government"
  | "legislature"
  | "leaders"
  | "bills"
  | "organizations"
  | "rankings";

type SectionPlan = { id: SectionId; label: string };

const SECTION_PLAN: SectionPlan[] = [
  { id: "evidence-coverage", label: "Evidence Coverage" },
  { id: "governance-evidence", label: "Governance Evidence" },
  { id: "longitudinal", label: "Indicator History" },
  { id: "conditions", label: "Civica Conditions" },
  { id: "government", label: "Government" },
  { id: "legislature", label: "Legislature" },
  { id: "leaders", label: "Leaders" },
  { id: "bills", label: "Bills" },
  { id: "organizations", label: "Organizations" },
  { id: "rankings", label: "Rankings" },
];

/** One provenance entry rendered in a section's Sources strip. */
interface SectionSource {
  name: string;
  date: string;
  sourceId: string;
}

/**
 * Compact, full-width provenance strip at the foot of a section. Replaces the
 * old right-rail "Sources on this page" block — each section now carries only
 * the sources it actually renders, with the date Civica last recorded this
 * country's rows from that
 * source (a Civica retrieval clock, not a publisher vintage) and a
 * `<SourceDot>` (green=live, amber=frozen vintage).
 */
function SourcesStrip({ sources }: { sources: SectionSource[] }) {
  if (sources.length === 0) return null;
  return (
    <div className="civica-data-sources">
      <span className="civica-data-sources-label">Sources</span>
      <ul className="civica-data-sources-list">
        {sources.map((src) => (
          <li
            key={`${src.sourceId}-${src.name}`}
            className="civica-data-source"
          >
            <span className="civica-data-source-name">
              {src.name}
              <SourceDot source={src.sourceId} retrievedAt={src.date} />
            </span>
            <span className="civica-data-source-date">{src.date}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default async function CountryCivicaDataTab({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // getJurisdictionBySlug returns null only for a genuinely absent slug; a
  // database failure throws to the error boundary (PLT-026), so the page cache
  // never stores a false 404 for a real country.
  const jurisdiction = await getJurisdictionBySlug(slug);
  if (!jurisdiction) notFound();

  // Keep a fulfilled empty result distinct from an unavailable query. The
  // visible module uses that distinction rather than disappearing from the
  // reader navigation.
  const [
    governanceEvidenceResult,
    resolverFactsResult,
    indicatorHistoryResult,
    govStructureResult,
    leadersRowsResult,
    billsResult,
    organizationsResult,
    scoresRowsResult,
    sourceRows,
    conditionsReleaseResult,
    countrySourceDates,
  ] = await Promise.all([
    // With a configured database any failed read aborts the cached render,
    // so the page cache keeps the last good page (PLT-033). The unavailable
    // states below render only in the credential-free build.
    captureAtlasSurfaceQuery(() => getGovernanceEvidence(slug), {
      rethrow: isCachedRenderFailure,
    }),
    captureAtlasSurfaceQuery(
      () =>
        getCanonicalFactsForJurisdiction(
          jurisdiction.id,
          COUNTRY_EVIDENCE_SUPPORTED_FACT_KEYS,
        ),
      { rethrow: isCachedRenderFailure },
    ),
    captureAtlasSurfaceQuery(() => getIndicatorHistoryForCountry(slug), {
      rethrow: isCachedRenderFailure,
    }),
    captureAtlasSurfaceQuery(() => getGovernmentStructure(jurisdiction.id), {
      rethrow: isCachedRenderFailure,
    }),
    captureAtlasSurfaceQuery(() => getLeaderTimeline(jurisdiction.id), {
      rethrow: isCachedRenderFailure,
    }),
    captureAtlasSurfaceQuery(() => getBillsForJurisdiction(slug, 20), {
      rethrow: isCachedRenderFailure,
    }),
    captureAtlasSurfaceQuery(() => getCountryOrganizationsData(jurisdiction.id), {
      rethrow: isCachedRenderFailure,
    }),
    captureAtlasSurfaceQuery(
      () =>
        getScoresForJurisdiction(jurisdiction.id, {
          throwOnError: databaseFailureAbortsRender(),
        }),
      {
        rethrow: (error) =>
          isCiReleaseConsistencyError(error) || isCachedRenderFailure(error),
      },
    ),
    // Whole sources table for the per-section Sources strips.
    getAllSources().catch(
      fallbackWithoutDatabase(
        () => [] as Awaited<ReturnType<typeof getAllSources>>,
      ),
    ),
    captureAtlasSurfaceQuery(
      () => getConditionsForJurisdictions([jurisdiction.id]),
      { rethrow: isCachedRenderFailure },
    ),
    // This country's own latest retrieval per source (APR-D179).
    getCountrySourceDates(jurisdiction.id).catch(
      fallbackWithoutDatabase(() => new Map<string, Date>()),
    ),
  ]);
  // APR-D179: every date on this tab is the country's own latest record from
  // that source, not the source-wide sync time, so the cached page changes
  // only when this country's data does.
  const allSources = withCountrySourceDates(sourceRows, countrySourceDates);
  const wikidataSource = allSources.find((s) => s.id === "wikidata") ?? null;

  const governanceEvidenceRaw = atlasSurfaceQueryValue(governanceEvidenceResult);
  const governanceEvidence = governanceEvidenceRaw
    ? {
        ...governanceEvidenceRaw,
        rows: governanceEvidenceRaw.rows.map((row) => ({
          ...row,
          lastSyncAt:
            countrySourceDates.get(row.sourceId)?.toISOString() ?? null,
        })),
      }
    : null;
  const resolverFacts = atlasSurfaceQueryValue(resolverFactsResult);
  const indicatorHistory = atlasSurfaceQueryValue(indicatorHistoryResult);
  const govStructure = atlasSurfaceQueryValue(govStructureResult);
  const leadersRows = atlasSurfaceQueryValue(leadersRowsResult);
  // A fulfilled empty result remains a coverage state. An unavailable result
  // reaches FactbookBills as null so it receives its distinct outage state.
  const hasBills = billsResult.status === "available";
  const bills = hasBills ? billsResult.value : null;
  const organizations = atlasSurfaceQueryValue(organizationsResult);
  const scoresRows = atlasSurfaceQueryValue(scoresRowsResult);
  const conditionsRelease = atlasSurfaceQueryValue(conditionsReleaseResult);
  const orgChart = govStructure
    ? buildOrgChartFromGovernmentStructure(
        govStructure.bodies,
        govStructure.offices,
        govStructure.currentTerms,
      )
    : null;
  const visibleSections = SECTION_PLAN;

  // --- Per-section provenance --------------------------------------------
  // Each section's Sources strip lists ONLY the sources that section renders,
  // with the date Civica last recorded this country's rows from that source
  // (APR-D179). The <SourceDot> reads green/amber off the source id; the date
  // is a Civica retrieval clock, not a publisher vintage.
  const sourceById = new Map(allSources.map((s) => [s.id, s]));
  const syncDate = (id: string): string => {
    const d = sourceById.get(id)?.lastSyncAt ?? null;
    return d ? d.toISOString().slice(0, 10) : "Not yet synced";
  };
  const sourceEntry = (id: string): SectionSource => ({
    name: sourceLabel(id),
    date: syncDate(id),
    sourceId: id,
  });
  // Dedup a list of source ids preserving order.
  const dedup = (ids: string[]): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const id of ids) {
      if (id && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  };

  const governanceEvidenceSources: SectionSource[] = governanceEvidence
    ? dedup(governanceEvidence.rows.map((row) => row.sourceId)).map(sourceEntry)
    : [];

  // Government structure + leaders are Wikidata-derived; legislature seat
  // composition is IPU Parline; bills carry their own per-source provenance;
  // organizations are Wikidata-derived.
  const governmentSources: SectionSource[] = orgChart
    ? [sourceEntry("wikidata")]
    : [];
  const legislatureSources: SectionSource[] = [];
  const leadersSources: SectionSource[] = leadersRows?.length
    ? [sourceEntry("wikidata")]
    : [];
  const billsSources: SectionSource[] =
    bills?.rows.length
      ? dedup(bills.rows.map((b) => b.sourceId)).map(sourceEntry)
      : [];
  const organizationsSources: SectionSource[] = organizations?.memberships.length
    ? [sourceEntry("wikidata")]
    : [];
  // Rankings rows carry the two publisher measures held in the frozen Index
  // release. The former Civica composite is preserved research and is not
  // returned here. Each row's own SourceDot names its publisher edition and
  // manifest retrieval time, so this section renders no Sources strip: a later
  // source sync date beside the release rows would describe different data
  // (CLM-020). The names still feed the citation list below.
  const rankingsSources: SectionSource[] = scoresRows?.length
    ? dedup(scoresRows.map((r) => r.source)).map((id) => sourceEntry(id))
    : [];

  const wikidataRetrievedAt = wikidataSource?.lastSyncAt
    ? wikidataSource.lastSyncAt.toISOString()
    : null;

  // Build the section bodies once, server-side, then hand them to the client
  // switcher as props. The client component renders exactly these nodes — it
  // never re-fetches.
  const contentById: Record<SectionId, React.ReactNode> = {
    "evidence-coverage": (
      <CountryEvidenceCoverage
        slug={slug}
        countryName={jurisdiction.name}
        resolverFacts={resolverFacts}
      />
    ),
    "governance-evidence":
      governanceEvidenceResult.status === "unavailable" ? (
        <Banner variant="warn">
          Source-native governance observations are temporarily unavailable.
          Civica is not treating this as evidence that {jurisdiction.name} has
          no governance evidence.
        </Banner>
      ) : governanceEvidence && governanceEvidence.rows.length > 0 ? (
        <>
          <Banner variant="info">
            These publisher observations remain on their native scales. Civica
            does not average them, rank the country, or treat agreement as
            independent corroboration.
          </Banner>
          <GovernanceEvidenceTable
            countryName={jurisdiction.name}
            rows={governanceEvidence.rows}
          />
          <SourcesStrip sources={governanceEvidenceSources} />
        </>
      ) : (
        <Banner variant="info">
          No source-native governance observations are currently recorded for
          {jurisdiction.name}. This is a coverage state, not a judgment about
          the country.
        </Banner>
      ),
    longitudinal: (
      <CountryTrendSection
        slug={slug}
        embedded
        initialSeries={indicatorHistory}
        initialSources={allSources}
      />
    ),
    conditions: (
      <CivicaConditionsPanel
        jurisdictionId={jurisdiction.id}
        release={conditionsRelease}
        releaseStatus={conditionsReleaseResult.status}
      />
    ),
    government:
      govStructureResult.status === "unavailable" ? (
        <Banner variant="warn">
          Government-structure records are temporarily unavailable. Civica is
          not treating this as evidence that {jurisdiction.name} has no
          institutions.
        </Banner>
      ) : orgChart ? (
        <>
          <div className="civica-data-gov-structure">
            <p className="civica-data-gov-dek">
              How power is organised — the offices, bodies, and current
              officeholders.
            </p>
            <FactbookGovOrgChart
              chart={orgChart}
              countryName={jurisdiction.name}
            />
          </div>
          <SourcesStrip sources={governmentSources} />
        </>
      ) : (
        <Banner variant="info">
          No source-backed government-structure records have been compiled for
          {jurisdiction.name} yet. This is not a claim that the country has no
          institutions.
        </Banner>
      ),
    legislature: (
      <>
        <FactbookLegislature
          jurisdictionId={jurisdiction.id}
          countryName={jurisdiction.name}
        />
        <SourcesStrip sources={legislatureSources} />
      </>
    ),
    leaders: (
      <>
        <FactbookLeaders
          jurisdictionId={jurisdiction.id}
          countryName={jurisdiction.name}
          countrySlug={slug}
          retrievedAt={wikidataRetrievedAt}
          initialRows={leadersRows}
        />
        <SourcesStrip sources={leadersSources} />
      </>
    ),
    bills: (
      <>
        <FactbookBills
          countrySlug={slug}
          countryName={jurisdiction.name}
          initialResult={bills}
        />
        <SourcesStrip sources={billsSources} />
      </>
    ),
    organizations: (
      <>
        <FactbookOrganizations
          jurisdictionId={jurisdiction.id}
          countryName={jurisdiction.name}
          retrievedAt={wikidataRetrievedAt}
          initialData={organizations}
        />
        <SourcesStrip sources={organizationsSources} />
      </>
    ),
    rankings: (
      <ScoresAndRankings
        jurisdictionId={jurisdiction.id}
        countryName={jurisdiction.name}
        rows={scoresRows}
      />
    ),
  };

  const items: CivicaDataSectionItem[] = visibleSections.map((s) => ({
    id: s.id,
    label: s.label,
    content: contentById[s.id],
  }));

  // --- Citation footer ----------------------------------------------------
  // "Cite this page" box for the Civica Data tab. The data's vintage is the
  // source-native evidence reference year. Source names are deduped across every visible section's
  // provenance so the citation lists exactly what the page renders.
  const citeDataVintage = governanceEvidence
    ? `${governanceEvidence.year}-12-31`
    : null;
  const citeSourceNames = Array.from(
    new Set(
      [
        ...governanceEvidenceSources,
        ...(indicatorHistory ?? []).map((series) =>
          sourceEntry(series.sourceId),
        ),
        ...governmentSources,
        ...legislatureSources,
        ...leadersSources,
        ...billsSources,
        ...organizationsSources,
        ...rankingsSources,
      ].map((s) => s.name),
    ),
  );

  // Sidebar entries mirror the visible sections plus the same citation anchor
  // the Factbook tab exposes. The SAME <FactbookSidebar> (ReaderSidebar
  // primitive) renders inside the SAME grid geometry by owner mandate
  // (2026-07-05): the two tabs must never drift apart visually again.
  const sidebarItems = [
    ...visibleSections.map((s) => ({
      id: s.id,
      label: s.label,
    })),
    { id: "cite", label: "Cite this page" },
  ];

  return (
    <div className="factbook-tab">
      <div className="civica-data-body">
        <div className="factbook-left-rail">
          <CountryJumpSearch
            country={{ name: jurisdiction.name, iso2: jurisdiction.iso2 }}
          />
          <FactbookSidebar items={sidebarItems} />
        </div>

        <CivicaDataSections
          items={items}
          footer={
            <section
              id="cite"
              className="editorial-section"
              aria-labelledby="cite-heading"
            >
              <h2 id="cite-heading">Cite this page</h2>
              <CiteAccordion
                subject={`Civica Atlas — ${jurisdiction.name}`}
                pageTitle="Civica Data"
                url={`https://civicaatlas.org/country/${slug}/civica-data`}
                downloadSlug={slug}
                dataVintage={citeDataVintage}
                sourceNames={citeSourceNames}
              />
            </section>
          }
        />
      </div>
    </div>
  );
}
