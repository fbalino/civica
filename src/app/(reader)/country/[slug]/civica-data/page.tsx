import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { CivicaDataSections, type CivicaDataSectionItem } from "@/components/country/CivicaDataSections";
import { CountryDownloads } from "@/components/country-data/CountryDownloads";
import { FactbookBills } from "@/components/factbook/FactbookBills";
import { FactbookOrganizations } from "@/components/factbook/FactbookOrganizations";
import { IntentLink } from "@/components/IntentLink";
import { Notice } from "@/components/editorial/Notice";
import { CountryEvidenceCoverage, COUNTRY_EVIDENCE_SUPPORTED_FACT_KEYS } from "@/components/provenance/CountryEvidenceCoverage";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine, SourceNotes } from "@/components/sources/SourceNotes";
import { atlasSurfaceQueryValue, captureAtlasSurfaceQuery } from "@/lib/atlas/surface-query-state";
import { billsCoverageMessage, isBillsSupportedSlug } from "@/lib/bills/coverage";
import { isCiReleaseConsistencyError } from "@/lib/ci/release-selection";
import { absenceInWords, inWords } from "@/lib/country/data-findings";
import { countryFiles } from "@/lib/country/downloads";
import { measureSeries } from "@/lib/country/evidence";
import { getBillsForJurisdiction } from "@/lib/db/queries-bills";
import { getConditionsForJurisdictions, getConditionsWorld } from "@/lib/db/queries-conditions";
import { getCountrySourceDates } from "@/lib/db/queries-country-source-dates";
import { getGovernanceEvidence } from "@/lib/db/queries-governance-evidence";
import { getGovernanceEvidenceWorld } from "@/lib/db/queries-governance-evidence-world";
import { getLeaderTimeline } from "@/lib/db/queries-government";
import { getIndicatorHistoryForCountry, getIndicatorWorld } from "@/lib/db/queries-indicators";
import { getJurisdictionBySlug } from "@/lib/db/queries-jurisdictions";
import { getCountryOrganizationsData } from "@/lib/db/queries-organizations";
import { getScoresForJurisdiction } from "@/lib/db/queries-scores";
import { getCanonicalFactsForJurisdiction } from "@/lib/factbook/reconcile/api";
import { formatPublicNumber } from "@/lib/i18n/presentation";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { withOg } from "@/lib/og";
import { databaseFailureAbortsRender, fallbackWithoutDatabase, isCachedRenderFailure } from "@/lib/platform/cached-render";
import { inSentence } from "@/lib/text/place-in-sentence";
import type { Metadata } from "next";
import { amongStates, evidenceInFull, scalesOf, worldOf } from "./_sections/among";
import { conditionsFigureOf, conditionsInFull, conditionsOf, conditionsWorld } from "./_sections/conditions";
import { dataNotes, type DataNoteKey } from "./_sections/notes";
import { seriesInFull } from "./_sections/series";
import "@/app/styles/routes/civica-data.css";
import "@/components/almanac/almanac.css";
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
  const description = `Where ${jurisdiction.name} stands among all sovereign states on published measures of governance, the economy and development, with its bills, international memberships, evidence coverage, and downloads.`;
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

// Civica Data tab of the unified /country/[slug] page. It has one job: how the
// country compares with all others, and what Civica holds on it. Who governs
// it, its elections and each measure over the years are on the first tab.
//
// Every section is always there. An unavailable query and a successful empty
// result render distinct visible states, so nothing disappears from the page or
// from its list of contents. The masthead, the strip of tabs, and the AI drawer
// live in the shared layout.

type SectionId =
  | "rankings"
  | "conditions"
  | "bills"
  | "organizations"
  | "evidence-coverage"
  | "downloads"
  | "sources";

type SectionPlan = { id: SectionId; label: string; short?: string };

const SECTION_PLAN: SectionPlan[] = [
  { id: "rankings", label: "Among all states", short: "States" },
  { id: "conditions", label: "Conditions" },
  { id: "bills", label: "Bills" },
  { id: "organizations", label: "Organizations" },
  { id: "evidence-coverage", label: "What Civica holds", short: "Coverage" },
  { id: "downloads", label: "Downloads" },
  { id: "sources", label: "Sources" },
];

/** Sections this tab had, and where each stands on the first one. Their ids stay on the links that lead there, so an older address still ends somewhere. */
const MOVED = { government: "power", legislature: "legislature", leaders: "leaders", longitudinal: "evidence" } as const;

const NOTHING = "Nothing on record yet";
const count = (n: number, one: string, many: string) => `${formatPublicNumber(n)} ${n === 1 ? one : many}`;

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
  // reader navigation. With a configured database any failed read aborts the
  // cached render, so the page cache keeps the last good page (PLT-033). The
  // unavailable states below render only in the credential-free build.
  const read = <T,>(query: () => Promise<T>) => captureAtlasSurfaceQuery(query, { rethrow: isCachedRenderFailure });
  const [
    evidenceResult,
    evidenceWorldResult,
    indicatorWorldResult,
    scoresResult,
    conditionsResult,
    conditionsWorldResult,
    billsResult,
    organizationsResult,
    factsResult,
    historyResult,
    leadersResult,
    sourceDates,
  ] = await Promise.all([
    read(() => getGovernanceEvidence(slug)),
    // Every sovereign state in the same frozen release, to place this one.
    read(() => getGovernanceEvidenceWorld()),
    read(() => getIndicatorWorld()),
    captureAtlasSurfaceQuery(
      () => getScoresForJurisdiction(jurisdiction.id, { throwOnError: databaseFailureAbortsRender() }),
      { rethrow: (error) => isCiReleaseConsistencyError(error) || isCachedRenderFailure(error) },
    ),
    read(() => getConditionsForJurisdictions([jurisdiction.id])),
    read(() => getConditionsWorld()),
    read(() => getBillsForJurisdiction(slug, 20)),
    read(() => getCountryOrganizationsData(jurisdiction)),
    read(() => getCanonicalFactsForJurisdiction(jurisdiction.id, COUNTRY_EVIDENCE_SUPPORTED_FACT_KEYS)),
    read(() => getIndicatorHistoryForCountry(slug)),
    // Only for how many there are to download.
    read(() => getLeaderTimeline(jurisdiction.id)),
    // This country's own latest retrieval per source (APR-D179), so the cached
    // page changes only when this country's data does.
    getCountrySourceDates(jurisdiction.id).catch(fallbackWithoutDatabase(() => new Map<string, Date>())),
  ]);

  const { name } = jurisdiction;
  const place = inSentence(name);
  /** The day Civica last recorded this country's own rows from a source: a retrieval clock, never a publisher's date. */
  const readOn = (sourceId: string): string | null => sourceDates.get(sourceId)?.toISOString() ?? null;

  const evidenceRow = atlasSurfaceQueryValue(evidenceResult);
  const evidence = evidenceRow
    ? { ...evidenceRow, rows: evidenceRow.rows.map((row) => ({ ...row, lastSyncAt: readOn(row.sourceId), missingReason: absenceInWords(row.missingReason) })) }
    : null;
  const scores = atlasSurfaceQueryValue(scoresResult);
  const release = atlasSurfaceQueryValue(conditionsResult);
  const history = atlasSurfaceQueryValue(historyResult) ?? [];
  const facts = atlasSurfaceQueryValue(factsResult);
  const organizations = atlasSurfaceQueryValue(organizationsResult);
  // A fulfilled empty result remains a coverage state. An unavailable result
  // reaches FactbookBills as null so it receives its distinct outage state.
  const hasBills = billsResult.status === "available";
  const bills = hasBills ? billsResult.value : null;

  const indices = atlasSurfaceQueryValue(indicatorWorldResult) ?? [];
  const states = worldOf(atlasSurfaceQueryValue(evidenceWorldResult) ?? {}, indices);
  const world = conditionsWorld(release?.release.releaseId, atlasSurfaceQueryValue(conditionsWorldResult) ?? [], indices);
  const components = (release?.calculations ?? []).flatMap((calculation) => calculation.components);
  const isHeld = components.some(({ nativeValue }) => nativeValue !== null);
  const isUnplaced = [evidenceWorldResult, indicatorWorldResult].some(({ status }) => status === "unavailable");
  const isUncompared = [conditionsResult, conditionsWorldResult].some(({ status }) => status === "unavailable");

  const factsHeld = Object.values(facts ?? {}).filter(({ canonical }) => canonical).length;
  const files = countryFiles({ slug, facts: factsHeld, evidence: evidence !== null, series: history, officeholders: atlasSurfaceQueryValue(leadersResult)?.length ?? 0 });
  const scales = evidence ? scalesOf(slug, states).length : 0;
  const measures = conditionsOf(slug, world).length;
  const memberships = organizations?.memberships.filter(({ status }) => status === "current").length ?? 0;
  // The release has a row for every state in the sovereign-state total, and for
  // nowhere else. A place outside it can still be covered by the publishers.
  const outsideRelease = evidenceResult.status === "available" && !evidence;
  const status = directory.rows.find((row) => row.slug === slug)?.statusLabel;

  // In reading order: each part cites its sources as it is written, and a
  // source keeps the number of its first mention.
  const notes = dataNotes({
    readOn,
    evidence,
    series: measureSeries(history, null),
    components,
    scores: scores ?? [],
    bills: bills?.rows ?? [],
    membersReadOn: organizations?.memberships.find(({ sourceId }) => sourceId)?.sourceRetrievedAt ?? null,
  });
  const { cite } = notes;
  const billNotes = [...new Set(bills?.rows.map(({ sourceId }) => sourceId))].map((sourceId): [string, DataNoteKey] => [sourceId, `bills-${sourceId}`]);

  const among = isUnplaced ? (
    <Notice tone="warning">The figures of the other states are temporarily unavailable.</Notice>
  ) : evidence && scales > 0 ? (
    amongStates({ slug, countryName: name, year: evidence.year, world: states, rows: evidence.rows }, cite)
  ) : null;
  const contentById: Record<SectionId, ReactNode> = {
    rankings:
      evidenceResult.status === "unavailable" ? (
        <Notice tone="warning">
          The publishers&rsquo; estimates are temporarily unavailable. That does
          not mean that none covers {place}.
        </Notice>
      ) : evidence ? (
        <>
          {among}
          {evidenceInFull({ countryName: name, jurisdictionId: jurisdiction.id, evidence, scores }, cite)}
        </>
      ) : null,
    conditions: isUncompared || !release ? (
      <Notice tone="warning">
        Conditions data is temporarily unavailable. That does not mean that {place} has none.
      </Notice>
    ) : (
      <>
        {conditionsFigureOf({ slug, countryName: name, release, world }, cite)}
        {isHeld ? conditionsInFull({ jurisdictionId: jurisdiction.id, release }) : null}
      </>
    ),
    bills: (
      <FactbookBills
        countrySlug={slug}
        countryName={name}
        initialResult={bills}
        marks={Object.fromEntries(billNotes.map(([sourceId, key]) => [sourceId, <SourceMark key={sourceId} notes={cite(key)} />]))}
        source={<SourceLine notes={cite(...billNotes.map(([, key]) => key))} />}
      />
    ),
    organizations: (
      <FactbookOrganizations slug={slug} countryName={name} data={organizations} source={organizations?.memberships.length ? <SourceLine notes={cite("members")} /> : null} />
    ),
    "evidence-coverage": (
      <CountryEvidenceCoverage slug={slug} iso3={jurisdiction.iso3} countryName={name} resolverFacts={facts} source={<SourceLine notes={cite("held")} />} />
    ),
    downloads: (
      <>
        <CountryDownloads countryName={name} files={files} />
        {seriesInFull({ slug, series: history }, cite)}
      </>
    ),
    sources: null,
  };
  const listed = notes.list();
  contentById.sources = (
    <>
      <SourceNotes notes={listed} fold />
      <div id="cite" className="country-cite">
        <CiteAccordion
          subject={`Civica Atlas — ${name}`}
          pageTitle="Civica Data"
          url={`https://civicaatlas.org/country/${slug}/civica-data`}
          downloadSlug={slug}
          // The vintage of the page is the year its comparison is of.
          dataVintage={evidence ? `${evidence.year}-12-31` : null}
          sourceNames={[...new Set(listed.publishers.map(({ disclosure }) => disclosure.label))]}
        />
      </div>
    </>
  );

  // The list the page opens with says what each section holds, from the same
  // rows the section draws.
  const outside = outsideRelease ? "Compares only sovereign states" : NOTHING;
  const says: Record<SectionId, string> = {
    rankings: scales > 0 ? `Its place on ${inWords(scales)} published ${scales === 1 ? "scale" : "scales"}` : outside,
    conditions: measures > 0 ? `Its place on ${inWords(measures)} more ${measures === 1 ? "measure" : "measures"}` : outside,
    bills: bills?.rows.length ? `The latest ${bills.rows.length}, and where each one stands` : "Not followed here",
    organizations: memberships ? `On ${inWords(memberships)} of Civica’s checked lists` : NOTHING,
    "evidence-coverage": facts ? `${count(factsHeld, "kind of fact", "kinds of fact")} on record` : "What is held, and what is missing",
    downloads: files.length ? count(files.length, "file", "files") : NOTHING,
    sources: count(listed.publishers.length, "record behind this page", "records behind this page"),
  };

  // A section with nothing on record keeps its place and its address, in one
  // line that says whose gap it is. A failed read is never one of these: it
  // has its own notice in the section's content.
  const absentById: Partial<Record<SectionId, ReactNode>> = {};
  if (outsideRelease) {
    absentById.rankings = (
      <span id="governance-evidence">
        These scales compare the states in Civica&rsquo;s sovereign-state total.{" "}
        {status ? `Civica files ${place} as “${status}”, so it is not drawn on them.` : `It leaves out ${place}.`}
        {history.some(({ points }) => points.length > 0) ? (
          <> What the publishers print about it is on the Factbook tab, under <a href={`/country/${slug}#evidence`}>Evidence</a>.</>
        ) : null}
      </span>
    );
  } else if (evidence && scales === 0 && !isUnplaced && evidence.rows.every(({ value }) => value === null) && !scores?.length) {
    absentById.rankings = <span id="governance-evidence">No publisher in this release has a figure for {place} in {evidence.year}. That is their scope, and says nothing about the place.</span>;
  }
  if (!isUncompared && !isHeld && measures === 0) {
    absentById.conditions = outsideRelease
      ? "This comparison, too, has only the states in Civica’s sovereign-state total."
      : `The conditions release has no figure for ${place}.`;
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
  if (files.length === 0 && history.length === 0) {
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
    dek: s.id === "sources" ? <p>Numbers are publishers and letters are Civica’s own arithmetic, as marked on this page. The date is the day Civica last read this country’s records from each.</p> : undefined,
    content: contentById[s.id],
  }));
  const elsewhere = Object.fromEntries(Object.entries(MOVED).map(([id, at]) => [id, `/country/${slug}#${at}`]));
  const moved = (id: keyof typeof MOVED, words: string) => <IntentLink id={id} href={elsewhere[id]}>{words}</IntentLink>;

  return (
    <div className="page civica-data">
      <CivicaDataSections
        lead={
          <>
            {outsideRelease ? `What Civica holds on ${place}` : `How ${place} compares with every other state, and what Civica holds on it`}.{" "}
            <span>
              The Factbook tab has its {moved("government", "government")}, {moved("legislature", "legislature")}, {moved("leaders", "leaders")} and {moved("longitudinal", "measures over time")}.
            </span>
          </>
        }
        items={items}
        elsewhere={elsewhere}
      />
    </div>
  );
}
