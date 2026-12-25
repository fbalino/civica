import { notFound } from "next/navigation";
import { getBillsForJurisdiction } from "@/lib/db/queries-bills";
import { getConditionsExtremes, getConditionsForJurisdictions } from "@/lib/db/queries-conditions";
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
import { getGovernanceEvidenceWorld } from "@/lib/db/queries-governance-evidence-world";
import { getGovernanceEvidence } from "@/lib/db/queries-governance-evidence";
import {
  billsCoverageMessage,
  isBillsSupportedSlug,
} from "@/lib/bills/coverage";
import { topPosts } from "@/lib/country/top-posts";
import { getFactbookGovernmentTexts } from "@/lib/db/queries-factbook-government";
import { calendarDate } from "@/lib/elections/date-status";
import { countryFiles } from "@/lib/country/downloads";
import { absenceInWords, inWords } from "@/lib/country/data-findings";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { inSentence } from "@/lib/text/place-in-sentence";
import { formatPublicNumber } from "@/lib/i18n/presentation";
import { FactbookGovOrgChart } from "@/components/factbook/FactbookGovOrgChart";
import { getCabinetRosterProvenance } from "@/lib/factbook/cabinet-roster-provenance";
import { buildOrgChartFromGovernmentStructure } from "@/lib/factbook/gov-org-chart";
import { FactbookLegislature } from "@/components/factbook/FactbookLegislature";
import { FactbookLeaders } from "@/components/factbook/FactbookLeaders";
import { FactbookBills } from "@/components/factbook/FactbookBills";
import { FactbookOrganizations } from "@/components/factbook/FactbookOrganizations";
import { ScoresAndRankings } from "@/components/scores/ScoresAndRankings";
import { GovernanceEvidenceTable } from "@/components/governance-evidence/GovernanceEvidenceTable";
import {
  CivicaDataSections,
  type CivicaDataSectionItem,
} from "@/components/country/CivicaDataSections";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { sourceLabel } from "@/lib/data/sources";
import { CountryTrendSection } from "@/components/ci/CountryTrendSection";
import { AmongStates, scalesWith } from "@/components/country-data/AmongStates";
import { CountryConditions } from "@/components/country-data/CountryConditions";
import { CountryDownloads } from "@/components/country-data/CountryDownloads";
import { EvidenceMeasures } from "@/components/country-data/EvidenceMeasures";
import { Disclosure } from "@/components/editorial/Disclosure";
import { FigureSection } from "@/components/editorial/FigureSection";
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
import { Notice } from "@/components/editorial/Notice";
import "@/app/styles/routes/civica-data.css";
import "@/components/almanac/almanac.css";
import "@/components/factbook/legislature.css";
import "@/components/conditions/conditions-country.css";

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

// Civica Data tab of the unified /country/[slug] page: the figures behind the
// first tab, each on its publisher's own scale, with what is missing said in
// so many words and every file a reader can take away.
//
// Every section is always there. An unavailable query and a successful empty
// result render distinct visible states, so nothing disappears from the page or
// from its list of contents. The masthead, the strip of tabs, and the AI drawer
// live in the shared layout.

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
  | "rankings"
  | "downloads";

type SectionPlan = { id: SectionId; label: string; short?: string };

const SECTION_PLAN: SectionPlan[] = [
  { id: "governance-evidence", label: "Governance evidence", short: "Evidence" },
  { id: "longitudinal", label: "Indicator history", short: "History" },
  { id: "rankings", label: "Among all states", short: "States" },
  { id: "conditions", label: "Conditions" },
  { id: "government", label: "Government" },
  { id: "legislature", label: "Legislature" },
  { id: "leaders", label: "Leaders" },
  { id: "bills", label: "Bills" },
  { id: "organizations", label: "Organizations" },
  { id: "evidence-coverage", label: "Evidence coverage", short: "Coverage" },
  { id: "downloads", label: "Downloads" },
];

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
    evidenceWorldResult,
    conditionsExtremesResult,
    factbookTextsResult,
    roster,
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
    captureAtlasSurfaceQuery(() => getCountryOrganizationsData(jurisdiction), {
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
    // Every sovereign state in the same frozen release, to place this one.
    captureAtlasSurfaceQuery(() => getGovernanceEvidenceWorld(), {
      rethrow: isCachedRenderFailure,
    }),
    // The lowest and the highest state on each conditions figure.
    captureAtlasSurfaceQuery(() => getConditionsExtremes(), {
      rethrow: isCachedRenderFailure,
    }),
    // Whom the Factbook names for the two highest posts, beside the record.
    captureAtlasSurfaceQuery(() => getFactbookGovernmentTexts([jurisdiction.id]), {
      rethrow: isCachedRenderFailure,
    }),
    // The roster of the other posts and its day. A failed read drops the
    // credit, never the section.
    getCabinetRosterProvenance({ jurisdictionId: jurisdiction.id }),
  ]);
  // APR-D179: every date on this tab is the country's own latest record from
  // that source, not the source-wide sync time, so the cached page changes
  // only when this country's data does.
  const allSources = withCountrySourceDates(sourceRows, countrySourceDates);

  const governanceEvidenceRaw = atlasSurfaceQueryValue(governanceEvidenceResult);
  const governanceEvidence = governanceEvidenceRaw
    ? {
        ...governanceEvidenceRaw,
        rows: governanceEvidenceRaw.rows.map((row) => ({
          ...row,
          lastSyncAt:
            countrySourceDates.get(row.sourceId)?.toISOString() ?? null,
          missingReason: absenceInWords(row.missingReason),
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
  const factbookPosts = atlasSurfaceQueryValue(factbookTextsResult)?.get(jurisdiction.id)?.government;
  const posts = topPosts(leadersRows ?? [], factbookPosts, calendarDate(new Date()));
  const orgChart = govStructure
    ? buildOrgChartFromGovernmentStructure(
        govStructure.bodies,
        govStructure.offices,
        govStructure.currentTerms,
        posts,
        roster?.rosterUpdated,
      )
    : null;

  // The day Civica last recorded this country's own rows from a source
  // (APR-D179): a retrieval clock, never a publisher's date.
  const retrieved = (sourceId: string): string | null =>
    countrySourceDates.get(sourceId)?.toISOString() ?? null;
  const evidenceWorld = atlasSurfaceQueryValue(evidenceWorldResult);
  const conditionsExtremes =
    atlasSurfaceQueryValue(conditionsExtremesResult) ?? [];
  const wikidataRetrievedAt = retrieved("wikidata");
  const name = jurisdiction.name;
  const place = inSentence(name);

  const factsHeld = Object.values(resolverFacts ?? {}).filter(
    ({ canonical }) => canonical,
  ).length;
  const newerHdi = (indicatorHistory ?? []).some(
    ({ sourceId, points }) => sourceId === "undp_hdi" && points.length > 0,
  );
  const files = countryFiles({
    slug,
    facts: factsHeld,
    evidence: governanceEvidence !== null,
    series: indicatorHistory ?? [],
    officeholders: leadersRows?.length ?? 0,
  });

  const contentById: Record<SectionId, React.ReactNode> = {
    "governance-evidence":
      governanceEvidenceResult.status === "unavailable" ? (
        <Notice tone="warning">
          The publishers&rsquo; estimates are temporarily unavailable. That does
          not mean that none covers {place}.
        </Notice>
      ) : governanceEvidence ? (
        <>
          <EvidenceMeasures
            slug={slug}
            countryName={jurisdiction.name}
            year={governanceEvidence.year}
            rows={governanceEvidence.rows}
            history={indicatorHistory}
            retrieved={retrieved}
          />
          <Disclosure
            summary="Each measure in full: what it covers, its edition, and the publisher’s file"
          >
            <GovernanceEvidenceTable
              countryName={jurisdiction.name}
              rows={governanceEvidence.rows}
            />
          </Disclosure>
        </>
      ) : null,
    longitudinal: (
      <CountryTrendSection
        slug={slug}
        countryName={jurisdiction.name}
        initialSeries={indicatorHistory}
        initialSources={allSources}
        evidence={governanceEvidence}
      />
    ),
    rankings: (
      <>
        {evidenceWorldResult.status === "unavailable" ? (
          <Notice tone="warning">
            The figures of the other states are temporarily unavailable.
          </Notice>
        ) : !governanceEvidence ? null : (
          <AmongStates
            slug={slug}
            countryName={jurisdiction.name}
            year={governanceEvidence.year}
            world={evidenceWorld ?? {}}
            retrieved={retrieved}
          />
        )}
        <FigureSection
          title={
            scoresRows?.length
              ? `${inWords(scoresRows.length).replace(/^./, (first) => first.toUpperCase())} ${scoresRows.length === 1 ? "figure" : "figures"} as Civica’s frozen release holds ${scoresRows.length === 1 ? "it" : "them"}`
              : "Civica’s frozen release"
          }
          notes={
            <p>
              Released sets do not change, so a citation of one stays right.{" "}
              <a href="/rankings">Every country, measure by measure</a>
            </p>
          }
        >
          <ScoresAndRankings
            jurisdictionId={jurisdiction.id}
            countryName={jurisdiction.name}
            rows={scoresRows}
          />
        </FigureSection>
      </>
    ),
    conditions: (
      <CountryConditions
        slug={slug}
        jurisdictionId={jurisdiction.id}
        countryName={jurisdiction.name}
        release={conditionsRelease}
        releaseStatus={conditionsReleaseResult.status}
        extremes={conditionsExtremes}
        newerHdi={newerHdi}
        retrieved={retrieved}
      />
    ),
    government:
      govStructureResult.status === "unavailable" ? (
        <Notice tone="warning">
          The records of the government are temporarily unavailable. That does
          not mean that {place} has no institutions.
        </Notice>
      ) : orgChart ? (
        <FactbookGovOrgChart
          chart={orgChart}
          posts={posts}
          countryName={jurisdiction.name}
          retrievedAt={wikidataRetrievedAt}
        />
      ) : null,
    legislature: (
      <FactbookLegislature
        jurisdictionId={jurisdiction.id}
        countryName={jurisdiction.name}
      />
    ),
    leaders: (
      <FactbookLeaders
        jurisdictionId={jurisdiction.id}
        countryName={jurisdiction.name}
        countrySlug={slug}
        retrievedAt={wikidataRetrievedAt}
        factbook={factbookPosts}
        roster={roster}
        initialRows={leadersRows}
      />
    ),
    bills: (
      <FactbookBills
        countrySlug={slug}
        countryName={jurisdiction.name}
        initialResult={bills}
      />
    ),
    organizations: (
      <FactbookOrganizations
        slug={jurisdiction.slug}
        countryName={jurisdiction.name}
        data={organizations}
      />
    ),
    "evidence-coverage": (
      <CountryEvidenceCoverage
        slug={slug}
        iso3={jurisdiction.iso3}
        countryName={jurisdiction.name}
        resolverFacts={resolverFacts}
      />
    ),
    downloads: <CountryDownloads countryName={name} files={files} />,
  };

  // The list the page opens with says what each section holds, from the same
  // rows the section draws.
  const count = (n: number, one: string, many: string) =>
    `${formatPublicNumber(n)} ${n === 1 ? one : many}`;
  const conditionsHeld = (conditionsRelease?.calculations ?? [])
    .flatMap(({ components }) => components)
    .filter(({ nativeValue }) => nativeValue !== null);
  // The Human Development Index stands under Indicator history where a series holds it.
  const conditionsShown = conditionsHeld.filter(
    ({ componentId }) => !(newerHdi && componentId === "hdi"),
  );
  const members = organizations?.memberships.filter(
    ({ status }) => status === "current",
  ).length;
  const chambers = govStructure?.bodies.filter(
    ({ branch }) => branch === "legislative",
  );
  const NOTHING = "Nothing on record yet";
  // The release has a row for every state in the sovereign-state total, and for
  // nowhere else. A place outside it can still be covered by the publishers.
  const outsideRelease =
    governanceEvidenceResult.status === "available" && !governanceEvidence;
  const estimates =
    governanceEvidence?.rows.filter(({ value }) => value !== null).length ?? 0;
  const scales = scalesWith(slug, evidenceWorld ?? {});
  const seriesHeld = (indicatorHistory ?? []).filter(
    ({ points }) => points.length > 0,
  );
  const ministers = leadersRows?.some(
    ({ officeType }) => officeType === "cabinet",
  );
  const says: Record<SectionId, string> = {
    "governance-evidence": estimates && governanceEvidence
      ? `${count(estimates, "measure", "measures")} for ${governanceEvidence.year}`
      : outsideRelease
        ? "Not in this release"
        : NOTHING,
    longitudinal: seriesHeld.length
      ? `${count(seriesHeld.length, "series", "series")}, from ${Math.min(...seriesHeld.flatMap(({ points }) => points.map(({ year }) => year)))}`
      : NOTHING,
    rankings: scales
      ? `Its place on ${inWords(scales)} published ${scales === 1 ? "scale" : "scales"}`
      : scoresRows?.length
        ? `${count(scoresRows.length, "figure", "figures")} from a frozen release`
        : NOTHING,
    conditions: conditionsShown.length
      ? count(conditionsShown.length, "figure", "figures")
      : outsideRelease
        ? "Not in this release"
        : NOTHING,
    government: orgChart
      ? count(orgChart.officeholderCount, "person in office", "people in office")
      : NOTHING,
    legislature: chambers?.length
      ? chambers.map((chamber) => chamber.name).join(" and ")
      : NOTHING,
    leaders: leadersRows?.length
      ? `Who leads, since when${ministers ? ", and the cabinet" : ""}`
      : NOTHING,
    bills: bills?.rows.length
      ? `The latest ${bills.rows.length}, and where each one stands`
      : "Not followed here",
    organizations: members ? `${count(members, "membership", "memberships")} on record` : NOTHING,
    "evidence-coverage": resolverFacts
      ? `${count(factsHeld, "kind of fact", "kinds of fact")} on record`
      : "What is held, and what is missing",
    downloads: files.length
      ? count(files.length, "file", "files")
      : NOTHING,
  };

  // A section with nothing on record keeps its place and its address, in one
  // line that says whose gap it is. A failed read is never one of these: it
  // has its own notice in the section's content.
  const absentById: Partial<Record<SectionId, React.ReactNode>> = {};
  const status = directory.rows.find((row) => row.slug === slug)?.statusLabel;
  if (outsideRelease) {
    absentById["governance-evidence"] = (
      <>
        This release has a row only for the states in Civica&rsquo;s
        sovereign-state total.{" "}
        {status
          ? `Civica files ${place} as “${status}”, so it has none here.`
          : `It has none for ${place}.`}
        {seriesHeld.length ? (
          <>
            {" "}What the publishers print about it is under{" "}
            <a href="#longitudinal">Indicator history</a>.
          </>
        ) : null}
      </>
    );
  } else if (governanceEvidence && estimates === 0) {
    absentById["governance-evidence"] = `No publisher in this release has a figure for ${place} in ${governanceEvidence.year}. That is their scope, and says nothing about the place.`;
  }
  if (
    evidenceWorldResult.status === "available" &&
    scales === 0 &&
    scoresRowsResult.status === "available" &&
    !scoresRows?.length
  ) {
    absentById.rankings = outsideRelease
      ? `The scales compare the states in Civica’s sovereign-state total, which leaves out ${place}.`
      : `No figure for ${place} is on these scales, so it has no place among the others.`;
  }
  if (indicatorHistoryResult.status === "available" && !indicatorHistory?.length) {
    absentById.longitudinal = `No published series on record covers ${place}. That does not mean that nothing changed.`;
  }
  if (conditionsReleaseResult.status === "available" && conditionsHeld.length === 0) {
    absentById.conditions = outsideRelease
      ? `The conditions release, too, has rows only for the states in Civica’s sovereign-state total.`
      : `The conditions release has no figure for ${place}.`;
  }
  if (govStructureResult.status === "available") {
    if (!orgChart) {
      absentById.government = `No sourced record of the institutions of ${place} is on file yet. That does not mean that it has none.`;
    }
    if (!chambers?.length) {
      absentById.legislature = `No chamber of ${place} is on file. That does not mean that it has none.`;
    }
  }
  if (leadersRowsResult.status === "available" && !leadersRows?.length) {
    absentById.leaders = `No sourced record of who holds office in ${place} is on file yet.`;
  }
  if (!isBillsSupportedSlug(slug)) {
    absentById.bills = (
      <>
        {billsCoverageMessage(name)}{" "}
        <a href="/methodology/source-coverage#bills">How complete each one is</a>
      </>
    );
  }
  if (organizationsResult.status === "available" && !organizations?.memberships.length) {
    absentById.organizations = `No sourced record of the organizations ${place} belongs to is on file yet. That does not mean that it belongs to none.`;
  }
  if (files.length === 0) {
    absentById.downloads = `There is no file about ${place} to take away yet.`;
  }

  // Every section, whatever it holds.
  const visibleSections = SECTION_PLAN;
  const items: CivicaDataSectionItem[] = visibleSections.map((s) => ({
    absent: absentById[s.id],
    id: s.id,
    label: s.label,
    short: s.short,
    says: says[s.id],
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
        ...(governanceEvidence?.rows ?? []).map((row) => row.sourceId),
        ...(indicatorHistory ?? []).map((series) => series.sourceId),
        ...(orgChart || leadersRows?.length ? ["wikidata"] : []),
        ...(orgChart?.hasRosterOffices ? ["cia_world_leaders"] : []),
        ...(bills?.rows ?? []).map((b) => b.sourceId),
        ...(organizations?.memberships.length
          ? ["civica_organization_roster_v1"]
          : []),
        ...(scoresRows ?? []).map((r) => r.source),
      ].map((id) => sourceLabel(id)),
    ),
  );

  return (
    <div className="page civica-data">
      <CivicaDataSections items={items} />
      <section
        id="cite"
        className="editorial-section"
        aria-label="Cite this page"
      >
        <CiteAccordion
          subject={`Civica Atlas — ${jurisdiction.name}`}
          pageTitle="Civica Data"
          url={`https://civicaatlas.org/country/${slug}/civica-data`}
          downloadSlug={slug}
          dataVintage={citeDataVintage}
          sourceNames={citeSourceNames}
        />
      </section>
    </div>
  );
}
