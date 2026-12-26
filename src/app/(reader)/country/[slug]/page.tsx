import { notFound } from "next/navigation";

import { Almanac } from "@/components/almanac/Almanac";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { CountrySection } from "@/components/country/CountrySection";
import { Notice, Note } from "@/components/editorial/Notice";
import type { LightboxImage } from "@/components/factbook/FactbookLightbox";
import { SourceDot } from "@/components/SourceDot";
import { SourceNotes } from "@/components/sources/SourceNotes";
import { ALMANAC_FACT_KEYS } from "@/lib/almanac/reconcile";
import { atlasLayerEdition } from "@/lib/atlas/layer-edition";
import { atlasSurfaceQueryValue, captureAtlasSurfaceQuery } from "@/lib/atlas/surface-query-state";
import { joinWords } from "@/lib/charts/words";
import { reconciliation } from "@/lib/content/site-state";
import { chambersOfLegislature, sizeGaps } from "@/lib/country/chambers";
import { writtenDate } from "@/lib/country/dates";
import { measureSeries } from "@/lib/country/evidence";
import { chambersOf, englishName, fieldOf, lineOf, partyListAnchor, postOf, presidentialVoteDates, presidentialVotes, unreadVote } from "@/lib/country/factbook-government";
import { cabinetOf, highestOf, rosterBefore, type Holder, type PostToday } from "@/lib/country/leaders";
import { isBillsSupportedSlug } from "@/lib/bills/coverage";
import { officialNames } from "@/lib/country/names";
import { withBelievedParties } from "@/lib/country/party-on-record";
import { gapsInPosts, principalsOf } from "@/lib/country/principals";
import { readGovernment } from "@/lib/country/powers";
import { remarksOn } from "@/lib/country/remarks";
import { capitalsInWords, peopleInWords, placeInWords } from "@/lib/country/sentence";
import { topPosts } from "@/lib/country/top-posts";
import { getCountryBounds } from "@/lib/data/country-bounds";
import { getCountryGallery } from "@/lib/data/country-photos";
import { sectionDataHasNormalizableGeographicName } from "@/lib/data/geographic-name-normalization";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { wikimediaUrl } from "@/lib/data/wikimedia-url";
import { db } from "@/lib/db";
import { getCountrySourceDates, withCountrySourceDates } from "@/lib/db/queries-country-source-dates";
import { NO_ELECTIONS } from "@/lib/country/elections";
import { getElectionOutlook } from "@/lib/db/queries-election-outlook";
import { getFactbookSections } from "@/lib/db/queries-factbook";
import { getGovernanceEvidence } from "@/lib/db/queries-governance-evidence";
import { getGovernmentStructure, getLeaderTimeline } from "@/lib/db/queries-government";
import { getIndicatorHistoryForCountry } from "@/lib/db/queries-indicators";
import { getJurisdictionBySlug } from "@/lib/db/queries-jurisdictions";
import { getLegislatureContext } from "@/lib/db/queries-legislature";
import { getAllSources } from "@/lib/db/queries-sources";
import { calendarDate } from "@/lib/elections/date-status";
import { isCabinetRosterStale } from "@/lib/factbook/cabinet-roster";
import { getHeadsLists } from "@/lib/factbook/heads-lists";
import { getCabinetRosterProvenance } from "@/lib/factbook/cabinet-roster-provenance";
import { getLegislatureForJurisdiction } from "@/lib/factbook/legislature";
import { seatSourceOf, seatVoteOf } from "@/lib/legislatures/chamber-view";
import {
  FACTBOOK_RECONCILIATION_META,
  getCanonicalFactsForJurisdiction,
  getDistinctActiveSourcesForJurisdiction,
} from "@/lib/factbook/reconcile/api";
import { editionWords } from "@/lib/factbook/reconcile/reader-language";
import { buildFactSourcePanel } from "@/lib/factbook/reconcile/fact-panel-model";
import type { ResolverOutput } from "@/lib/factbook/reconcile/types";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { getCurrentEntityNameForms } from "@/lib/i18n/name-form-store";
import { fallbackWithoutDatabase, isCachedRenderFailure } from "@/lib/platform/cached-render";
import { comparedPanels, differSection } from "./_sections/differ";
import { electionsSection } from "./_sections/elections";
import { evidenceSection, historySection, PlaceLinks } from "./_sections/evidence";
import { COURTS_ID, governmentSection, printedAbove } from "./_sections/government";
import { leadersFigure } from "./_sections/leaders";
import { chamberInWords, legislatureSection } from "./_sections/legislature";
import { countryNotes, NOTE_SOURCES, sourceOfNote } from "./_sections/notes";
import { openingAnswers } from "./_sections/opening";
import { RECORD_FACT_KEYS, recordSection } from "./_sections/record";
import "@/app/styles/routes/factbook.css";
import "@/components/factbook/leaders.css";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

// No paths render at build time. Each one renders on its first visit (or the
// nightly rebuild) and is then served from the page cache.
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [];
}

/** Every fact this page may compare: the Almanac's, and those only the opening shows. */
const FACT_KEYS = [...new Set([...ALMANAC_FACT_KEYS, ...RECORD_FACT_KEYS, "vdem_row"])];

const galleryCaption = ({ caption, license }: { caption: string; license?: string }) =>
  `${caption}${license && license !== "Wikimedia Commons" ? ` · ${license}` : ""} · Wikimedia Commons`;

/** Places the Factbook covers in entries of their own, under this one's name for the whole. */
const COVERED_IN_PARTS: Readonly<Record<string, readonly { href: string; label: string }[]>> = {
  palestine: [{ href: "/country/gaza-gaza-strip", label: "the Gaza Strip" }, { href: "/country/west-bank", label: "the West Bank" }],
};

/** A photograph with its credit. The caption stands beside it, so it is not repeated as alternative text. */
const picture = (photo: { file: string; caption: string; license?: string }): LightboxImage => ({ src: wikimediaUrl(photo.file, 1200), alt: "", caption: galleryCaption(photo) });

const inBox = ({ holder, other }: PostToday) => (other ? undefined : ((h: Holder) => (h.party ? `${h.person}, ${h.party}` : h.person))(holder));

/**
 * The first page of a country: who governs it, how, and what several
 * publishers measure there; then the whole CIA World Factbook as something to
 * look things up in, with the figures Civica reconciles in their place. The
 * masthead and the strip of pages live in the shared layout. How the country
 * compares with all others, its bills and its memberships are on the Civica
 * Data page.
 */
export default async function CountryFactbookTab({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const jurisdiction = await getJurisdictionBySlug(slug);
  if (!jurisdiction) notFound();
  const { id, name } = jurisdiction;

  // Every read aborts the cached render when it fails with a configured
  // database, so no degraded page is cached (PLT-033). Without one, a part
  // that could not be read says so instead of looking empty.
  const read = <T,>(query: () => Promise<T>) => captureAtlasSurfaceQuery(query, { rethrow: isCachedRenderFailure });
  const [
    sectionsResult,
    factsResult,
    leadersResult,
    postsResult,
    legislatureResult,
    contextResult,
    electionsResult,
    historyResult,
    intervalsResult,
    rosterResult,
    headsResult,
    namesResult,
    citeSources,
    allSources,
    sourceDates,
  ] = await Promise.all([
    read(() => getFactbookSections(id)),
    // One read of the resolver for every value the page may show.
    read(() => getCanonicalFactsForJurisdiction(id, FACT_KEYS)),
    read(() => getLeaderTimeline(id)),
    // The same rows as the leaders, read once for both.
    read(() => getGovernmentStructure(id)),
    read(() => getLegislatureForJurisdiction(id)),
    read(() => getLegislatureContext(id)),
    read(() => getElectionOutlook(id)),
    read(() => getIndicatorHistoryForCountry(slug)),
    read(() => getGovernanceEvidence(slug)),
    read(() => getCabinetRosterProvenance({ jurisdictionId: id })),
    read(() => getHeadsLists([slug])),
    // Stored, source-backed official names. An absent one stays absent.
    read(() => getCurrentEntityNameForms(db, "jurisdiction", id)),
    // Every publisher that wrote an active row for this country.
    getDistinctActiveSourcesForJurisdiction(id).catch(fallbackWithoutDatabase(() => [] as Array<{ id: string; name: string }>)),
    getAllSources().catch(fallbackWithoutDatabase(() => [] as Awaited<ReturnType<typeof getAllSources>>)),
    // This country's own latest retrieval per source (APR-D179).
    getCountrySourceDates(id).catch(fallbackWithoutDatabase(() => new Map<string, Date>())),
  ]);
  const unread = [leadersResult, legislatureResult, contextResult, electionsResult, historyResult, intervalsResult].some(({ status }) => status === "unavailable");

  const today = calendarDate(new Date());
  const sections = sectionsResult.status === "available" ? sectionsResult.value : [];
  const stored = Object.fromEntries(sections.map(({ sectionName, sectionData }) => [sectionName, sectionData]));
  const government = stored.government;
  const renamesGulf = sectionDataHasNormalizableGeographicName(stored.geography);

  // Who holds the two highest posts, from both sources that name them.
  const leaders = withBelievedParties(atlasSurfaceQueryValue(leadersResult) ?? [], government, today);
  const chief = postOf(government, "chief of state");
  const headsList = atlasSurfaceQueryValue(headsResult)?.get(slug) ?? null;
  const posts = topPosts(leaders, government, today, headsList);
  const { head_of_government: head, head_of_state: state } = posts;
  const reading = readGovernment(government, { headOfState: state ? inBox(state) : undefined, headOfGovernment: head ? inBox(head) : undefined, headOfGovernmentPost: head?.holder.post, onePerson: head !== null && state !== null && head.holder.person === state.holder.person });
  const remarks = remarksOn(government);
  const related = COVERED_IN_PARTS[slug] ?? [];
  const status = jurisdiction.jurisdictionStatus;
  const isOwnState = status.type !== "dependency_or_territory" && status.type !== "aggregate_or_special_area";
  const roster = atlasSurfaceQueryValue(rosterResult);
  const { principals, others: otherPosts } = principalsOf({ rows: leaders, posts, government, rosterDay: roster?.rosterUpdated ?? null, today });
  const structure = atlasSurfaceQueryValue(postsResult);
  const rosterDate = roster?.rosterUpdated ? formatPublicDate(roster.rosterUpdated, "long") : null;
  // The heads can come from a later list than the stored cabinet.
  const rosterDays = [...new Set([roster?.rosterUpdated, ...Object.values(posts).flatMap((post) => [post?.list?.listedOn, post?.refuted?.listedOn])].filter((day) => day != null))].sort();

  const legislature = atlasSurfaceQueryValue(legislatureResult) ?? null;
  const chambers = chambersOfLegislature(legislature);
  const factbookChambers = chambersOf(government);
  const recorded = [legislature?.lower, legislature?.upper].filter((chamber) => chamber != null);
  const publishers = recorded.map((chamber) => seatSourceOf(chamber)?.id);
  // Two chambers often come from two votes, and a note that dates one of them would misdate the other.
  const seatVotes = [...new Set(recorded.flatMap((chamber) => seatVoteOf(chamber)?.slice(0, 7) ?? []))].map(writtenDate);
  const seatSources = (["ipu", "wikidata"] as const).filter((key) => publishers.includes(NOTE_SOURCES[key]));
  const allAppointed = factbookChambers.length > 0 && factbookChambers.every(({ filled }) => filled === "by appointment");
  const legislatureName = lineOf(government, "Legislative branch", "legislature name");

  const elections = atlasSurfaceQueryValue(electionsResult) ?? NO_ELECTIONS;
  const intervals = atlasSurfaceQueryValue(intervalsResult) ?? null;
  const series = measureSeries(atlasSurfaceQueryValue(historyResult) ?? [], intervals);

  const facts: Record<string, ResolverOutput> = atlasSurfaceQueryValue(factsResult) ?? {};
  const panels = new Map(Object.entries(facts).flatMap(([key, output]) => (output.canonical ? [[key, buildFactSourcePanel(key, output, jurisdiction.iso3)] as const] : [])));
  const compared = comparedPanels(panels.values());

  const dates = new Map(withCountrySourceDates(allSources, sourceDates).map((source) => [source.id, source.lastSyncAt?.toISOString().slice(0, 10) ?? null]));
  const spans = Object.fromEntries(series.map(({ key, values }) => [key, `Values from ${values[0].year} to ${values.at(-1)!.year}`]));
  const shownRows = RECORD_FACT_KEYS.flatMap((key) => facts[key]?.canonical ?? []);
  const figures = [...new Set(shownRows.map(({ sourceId }) => sourceId))].map((sourceId) => ({
    sourceId,
    // One publisher can stand behind several figures, each from an edition of its own.
    edition: [...new Set(shownRows.filter((row) => row.sourceId === sourceId).flatMap((row) => editionWords(row.upstreamVintageLabel) ?? []))].join("; ") || null,
  }));
  const notes = countryNotes({ readOn: (source) => dates.get(source) ?? null, regimeEdition: facts.vdem_row?.canonical ? atlasLayerEdition(facts.vdem_row.canonical) : null, rosterDate: rosterDays.length > 0 ? joinWords(rosterDays.map((day) => formatPublicDate(day, "long"))) : null, spans, seatVotes, figures });
  const { cite } = notes;

  const gallery = getCountryGallery({ iso3: jurisdiction.iso3, slug: jurisdiction.slug });
  // A figure under review stands in the record with its mark, not in a sentence.
  const people = facts.population_total?.isDisputed ? null : peopleInWords(facts.population_total?.canonical?.factValueNumeric ?? jurisdiction.population);

  // In reading order: each part cites its sources as it is written, and a
  // source keeps the number of its first mention.
  const opening = openingAnswers(
    {
      head,
      state,
      chambers,
      lapsed: !state && chief?.until && chief.until < today ? { ...chief, until: chief.until } : null,
      authority: remarks.authority,
      seatSources,
      allAppointed,
      partyList: partyListAnchor(government),
      legislature: legislatureName ? englishName(legislatureName) : null,
      seatsInWords: factbookChambers.length > 0 ? `${factbookChambers.map((chamber) => `${chamber.name}: ${chamberInWords(chamber)}`).join(". ")}.` : null,
      elections,
    },
    cite,
  );
  const record = recordSection(
    {
      name,
      iso2: jurisdiction.iso2,
      iso3: jurisdiction.iso3,
      official: officialNames(government, atlasSurfaceQueryValue(namesResult) ?? []),
      status,
      government,
      sentence: {
        text: placeInWords({ people, continent: jurisdiction.continent === name ? null : jurisdiction.continent, capital: jurisdiction.capital, status: status.label, isState: status.includeInSovereignStateCounts }),
        ofFactbook: government !== undefined && capitalsInWords(jurisdiction.capital) !== "",
      },
      people,
      facts,
      panels,
      compared: new Set(compared.map(({ factKey }) => factKey)),
      method: `${reconciliation.version.replace(/-beta$/, "")}${reconciliation.status === "beta" ? " (beta)" : ""}`,
      pictures: {
        bounds: getCountryBounds(jurisdiction.iso3),
        mapImages: gallery?.mapImages.map(picture) ?? [],
        photos: gallery?.photos.map(picture) ?? [],
        has3D: Boolean(process.env.NEXT_PUBLIC_MAPBOX_TOKEN),
      },
    },
    cite,
  );
  /** Whose count of seats stands beside the Factbook's. */
  const sizesBy = (id: string | undefined) => {
    const source = [legislature?.lower, legislature?.upper].find((chamber) => chamber?.id === id)?.source?.id;
    return source === NOTE_SOURCES.ipu ? "IPU Parline" : source === NOTE_SOURCES.wikidata ? "Wikidata" : "Civica’s record, which names no publisher";
  };
  const parts = [
    governmentSection(
      { name, slug, government, reading, remarks: remarks.others, isOwnState, leaders: leadersFigure({ slug, principals, posts, readOn: dates.get(NOTE_SOURCES.wikidata) ?? null }, cite), cabinet: cabinetOf(leaders, highestOf([head, state]), roster?.rosterUpdated ?? null), others: otherPosts, ...(structure ? gapsInPosts(structure) : { vacant: [], isUnsourced: false }), isRoster: roster?.hasRosterRows ?? false, rosterDate, isRosterOld: isCabinetRosterStale(roster?.rosterUpdated), rosterBefore: rosterBefore(head, roster?.hasRosterRows ? roster.rosterUpdated : null) },
      cite,
    ),
    legislatureSection({ name, slug, hasBills: isBillsSupportedSlug(slug), chambers, governing: [...new Set(recorded.flatMap(({ parties, governingPartyIds }) => parties.filter((party) => governingPartyIds.includes(party.id)).map((party) => party.name)))], seatSources, seatPages: recorded.flatMap((chamber) => { const url = seatSourceOf(chamber)?.url; return url ? [[chamber.name, url] as const] : []; }), sizes: sizeGaps(chambers, factbookChambers), sizesBy, partyList: partyListAnchor(government), factbook: factbookChambers, held: elections.held, facts: atlasSurfaceQueryValue(contextResult)?.keyFacts ?? null }, cite),
    electionsSection({ name, appointed: allAppointed ? (factbookChambers[0]?.name ?? null) : null, chambers, votes: presidentialVotes(government), unread: unreadVote(government), dates: presidentialVoteDates(government), elections }, cite),
    evidenceSection({ name, slug, series, intervalYear: intervals?.year ?? null }, cite),
    historySection({ name, slug, iso3: jurisdiction.iso3, series, background: fieldOf(stored.introduction, "Background"), independence: fieldOf(government, "Independence"), related }, cite),
    differSection({ name, panels: compared }, cite),
  ];
  const listed = notes.list();
  const numbered = new Set(listed.publishers.map(({ id: note }) => sourceOfNote(note)));
  const others = citeSources.filter((source) => !numbered.has(source.id));

  return (
    <div className="page country-page">
      {unread ? (
        <Notice tone="warning">
          Some records of {name} could not be read just now. The parts that need them look emptier than they are.
        </Notice>
      ) : null}
      {opening}
      {record}
      {parts.map((part, i) => <div key={i}>{part}</div>)}

      <CountrySection id="factbook" title="Almanac" dek={related.length > 0 ? <p>The CIA World Factbook has no entry for {name} as a whole. It covers <PlaceLinks places={related} /> on pages of their own.</p> : <p>Everything the CIA World Factbook prints for {name}. A figure Civica compares between publishers names the one shown.</p>}>
        {sectionsResult.status === "unavailable" ? (
          <Notice tone="warning">
            Factbook sections are temporarily unavailable. This is a loading
            error, not a zero-data state for {jurisdiction.name}.
          </Notice>
        ) : related.length > 0 && sections.length === 0 ? null : (
          <Almanac
            place={name}
            sections={stored}
            toldAbove={["overview", ...printedAbove(government)]}
            aboveIn={{ href: `#${COURTS_ID}`, label: "Courts and constitution" }}
            facts={facts}
            retrievedAt={CIA_FACTBOOK_RETRIEVED_AT}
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
      </CountrySection>

      <CountrySection id="sources" title="Sources" dek={<p>Numbers are publishers and letters are Civica’s own arithmetic, as marked on this page. The date is the day Civica last read this country’s records from each.</p>}>
        <SourceNotes notes={listed} />
        {others.length > 0 ? (
          <>
            <h3 className="country-sources__title">Also behind the reconciled figures</h3>
            <ul className="country-sources">
              {others.map((source) => {
                const date = dates.get(source.id);
                return (
                  <li key={source.id}>
                    <span>
                      {source.name}
                      <SourceDot source={source.id} retrievedAt={date ?? null} />
                    </span>
                    <span>{date ? writtenDate(date) : "Not yet synced"}</span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
        <div id="cite" className="country-cite">
          <CiteAccordion
            subject={`Civica Atlas — ${name} — vintage ${FACTBOOK_RECONCILIATION_META.vintage.split("vintage ")[1] ?? ""}`}
            pageTitle={`${name} factbook`}
            url={`https://civicaatlas.org/country/${slug}`}
            downloadSlug={slug}
            dataVintage={reconciliation.firstVintageCutDate}
            sourceNames={citeSources.map((source) => source.name)}
          />
        </div>
      </CountrySection>
    </div>
  );
}
