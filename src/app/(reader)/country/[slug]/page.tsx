import { notFound } from "next/navigation";

import { Almanac } from "@/components/almanac/Almanac";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { CountrySection } from "@/components/country/CountrySection";
import { Notice, Note } from "@/components/editorial/Notice";
import type { LightboxImage } from "@/components/factbook/FactbookLightbox";
import { SourceDot } from "@/components/SourceDot";
import { SourceNotes } from "@/components/sources/SourceNotes";
import { ALMANAC_FACT_KEYS } from "@/lib/almanac/reconcile";
import { atlasSurfaceQueryValue, captureAtlasSurfaceQuery } from "@/lib/atlas/surface-query-state";
import { reconciliation } from "@/lib/content/site-state";
import { chambersOfLegislature, sizeGaps } from "@/lib/country/chambers";
import { writtenDate } from "@/lib/country/dates";
import { electionLines } from "@/lib/country/elections";
import { factbookVotes } from "@/lib/country/factbook-elections";
import { measureSeries } from "@/lib/country/evidence";
import { chambersOf, englishName, fieldOf, lineOf, partyListAnchor, postOf, presidentialVoteDates, presidentialVotes } from "@/lib/country/factbook-government";
import { cabinetOf, postToday, type Holder, type PostToday } from "@/lib/country/leaders";
import { officialNames } from "@/lib/country/names";
import { readGovernment } from "@/lib/country/powers";
import { remarksOn } from "@/lib/country/remarks";
import { capitalsInWords, peopleInWords, placeInWords } from "@/lib/country/sentence";
import { getCountryBounds } from "@/lib/data/country-bounds";
import { getCountryGallery, wikimediaUrl } from "@/lib/data/country-photos";
import { sectionDataHasNormalizableGeographicName } from "@/lib/data/geographic-name-normalization";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { db } from "@/lib/db";
import { getCountrySourceDates, withCountrySourceDates } from "@/lib/db/queries-country-source-dates";
import { getCountryElections } from "@/lib/db/queries-elections";
import { getFactbookSections } from "@/lib/db/queries-factbook";
import { getGovernanceEvidence } from "@/lib/db/queries-governance-evidence";
import { getLeaderTimeline } from "@/lib/db/queries-government";
import { getIndicatorHistoryForCountry } from "@/lib/db/queries-indicators";
import { getJurisdictionBySlug } from "@/lib/db/queries-jurisdictions";
import { getLegislatureContext } from "@/lib/db/queries-legislature";
import { getAllSources } from "@/lib/db/queries-sources";
import { calendarDate } from "@/lib/elections/date-status";
import { isCabinetRosterStale } from "@/lib/factbook/cabinet-roster";
import { getCabinetRosterProvenance } from "@/lib/factbook/cabinet-roster-provenance";
import { getLegislatureForJurisdiction } from "@/lib/factbook/legislature";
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
import { chamberInWords, legislatureSection } from "./_sections/legislature";
import { countryNotes, NOTE_SOURCES, sourceOfNote } from "./_sections/notes";
import { openingAnswers } from "./_sections/opening";
import { RECORD_FACT_KEYS, recordSection } from "./_sections/record";
import "@/app/styles/routes/factbook.css";

// Cached for a day; the daily operations.refresh-pages job re-renders it
// after the day's imports (PLT-033).
export const revalidate = 2592000;

// No paths render at build time. Each one renders on its first visit (or the
// nightly rebuild) and is then served from the page cache.
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [];
}

/** Every fact this page may compare: the Almanac's, and those only the opening shows. */
const FACT_KEYS = [...new Set([...ALMANAC_FACT_KEYS, ...RECORD_FACT_KEYS])];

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
 * masthead and the strip of pages live in the shared layout. Long tables,
 * bills and memberships are on the Civica Data page.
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
    legislatureResult,
    contextResult,
    electionsResult,
    historyResult,
    intervalsResult,
    rosterResult,
    namesResult,
    citeSources,
    allSources,
    sourceDates,
  ] = await Promise.all([
    read(() => getFactbookSections(id)),
    // One read of the resolver for every value the page may show.
    read(() => getCanonicalFactsForJurisdiction(id, FACT_KEYS)),
    read(() => getLeaderTimeline(id)),
    read(() => getLegislatureForJurisdiction(id)),
    read(() => getLegislatureContext(id)),
    read(() => getCountryElections(id)),
    read(() => getIndicatorHistoryForCountry(slug)),
    read(() => getGovernanceEvidence(slug)),
    read(() => getCabinetRosterProvenance({ jurisdictionId: id })),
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
  const leaders = atlasSurfaceQueryValue(leadersResult) ?? [];
  const chief = postOf(government, "chief of state");
  const head = postToday(leaders, "head_of_government", postOf(government, "head of government"), CIA_FACTBOOK_RETRIEVED_AT, today);
  const state = postToday(leaders, "head_of_state", chief, CIA_FACTBOOK_RETRIEVED_AT, today);
  const reading = readGovernment(government, { headOfState: state ? inBox(state) : undefined, headOfGovernment: head ? inBox(head) : undefined, headOfGovernmentPost: head?.holder.post, onePerson: head !== null && state !== null && head.holder.person === state.holder.person });
  const remarks = remarksOn(government);
  const related = COVERED_IN_PARTS[slug] ?? [];
  const status = jurisdiction.jurisdictionStatus;
  const isOwnState = status.type !== "dependency_or_territory" && status.type !== "aggregate_or_special_area";
  const roster = atlasSurfaceQueryValue(rosterResult);
  const rosterDate = roster?.rosterUpdated ? formatPublicDate(roster.rosterUpdated, "long") : null;

  const legislature = atlasSurfaceQueryValue(legislatureResult) ?? null;
  const chambers = chambersOfLegislature(legislature);
  const factbookChambers = chambersOf(government);
  const publishers = [legislature?.lower, legislature?.upper].map((chamber) => chamber?.source?.id);
  const seatSources = (["ipu", "wikidata"] as const).filter((key) => publishers.includes(NOTE_SOURCES[key]));
  const unsigned = [legislature?.lower, legislature?.upper].flatMap((chamber) => (chamber && !chamber.source && chamber.parties.length > 0 && !chamber.withheldReason ? [chamber.id] : []));
  const allAppointed = factbookChambers.length > 0 && factbookChambers.every(({ filled }) => filled === "by appointment");
  const legislatureName = lineOf(government, "Legislative branch", "legislature name");

  const elections = electionLines(atlasSurfaceQueryValue(electionsResult) ?? [], {
    place: name,
    today,
    chambers,
    factbookChambers,
    factbookHeld: factbookVotes(government, "most recent election date", isOwnState),
    factbookExpected: factbookVotes(government, "expected date of next election", isOwnState),
    edition: CIA_FACTBOOK_RETRIEVED_AT,
  });
  const intervals = atlasSurfaceQueryValue(intervalsResult) ?? null;
  const series = measureSeries(atlasSurfaceQueryValue(historyResult) ?? [], intervals);

  const facts: Record<string, ResolverOutput> = atlasSurfaceQueryValue(factsResult) ?? {};
  const panels = new Map(Object.entries(facts).flatMap(([key, output]) => (output.canonical ? [[key, buildFactSourcePanel(key, output, jurisdiction.iso3)] as const] : [])));
  const compared = comparedPanels(panels.values());

  const dates = new Map(withCountrySourceDates(allSources, sourceDates).map((source) => [source.id, source.lastSyncAt?.toISOString().slice(0, 10) ?? null]));
  const spans = Object.fromEntries(series.map(({ key, values }) => [key, `Values from ${values[0].year} to ${values.at(-1)!.year}`]));
  const seatVote = elections.held.find(({ office, source }) => office === "lower" && source === NOTE_SOURCES.ipu);
  const shownRows = RECORD_FACT_KEYS.flatMap((key) => facts[key]?.canonical ?? []);
  const figures = [...new Set(shownRows.map(({ sourceId }) => sourceId))].map((sourceId) => ({
    sourceId,
    // One publisher can stand behind several figures, each from an edition of its own.
    edition: [...new Set(shownRows.filter((row) => row.sourceId === sourceId).flatMap((row) => editionWords(row.upstreamVintageLabel) ?? []))].join("; ") || null,
  }));
  const notes = countryNotes({ readOn: (source) => dates.get(source) ?? null, rosterDate, spans, lastVote: seatSources.includes("ipu") && seatVote ? writtenDate(seatVote.date.slice(0, 7)) : null, figures });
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
      unsigned,
      allAppointed,
      partyList: partyListAnchor(government),
      legislature: legislatureName ? englishName(legislatureName) : null,
      seatsInWords: factbookChambers.length > 0 ? `${factbookChambers.map((chamber) => `${chamber.name}: ${chamberInWords(chamber)}`).join(". ")}.` : null,
      ahead: elections.ahead,
      passed: elections.passed,
      held: elections.held,
    },
    cite,
  );
  const record = recordSection(
    {
      name,
      iso2: jurisdiction.iso2,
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
      { name, slug, government, reading, remarks: remarks.others, isOwnState, posts: [...(state && !state.other ? [{ role: "Head of state", holder: state.holder }] : []), ...(head && !head.other && head.holder.person !== state?.holder.person ? [{ role: "Head of government", holder: head.holder }] : [])], cabinet: cabinetOf(leaders, [head, state].flatMap((post) => (post ? [post.holder.person] : []))), isRoster: roster?.hasRosterRows ?? false, rosterDate, isRosterOld: isCabinetRosterStale(roster?.rosterUpdated) },
      cite,
    ),
    legislatureSection({ name, slug, chambers, seatSources, unsigned, sizes: sizeGaps(chambers, factbookChambers), sizesBy, partyList: partyListAnchor(government), factbook: factbookChambers, facts: atlasSurfaceQueryValue(contextResult)?.keyFacts ?? null }, cite),
    electionsSection({ name, appointed: allAppointed ? (factbookChambers[0]?.name ?? null) : null, chambers, votes: presidentialVotes(government), dates: presidentialVoteDates(government), ...elections }, cite),
    evidenceSection({ name, slug, series, intervalYear: intervals?.year ?? null }, cite),
    historySection({ name, slug, series, background: fieldOf(stored.introduction, "Background"), independence: fieldOf(government, "Independence"), related }, cite),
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
                const date = dates.get(source.id) ?? "Not yet synced";
                return (
                  <li key={source.id}>
                    <span>
                      {source.name}
                      <SourceDot source={source.id} retrievedAt={date} />
                    </span>
                    <span>{date}</span>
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
