import Link from "next/link";
import { IntentLink } from "@/components/IntentLink";

import type { Measure } from "@/components/charts/distribution";
import { incomeLayer, regimeLayer, StateTiles } from "@/components/charts/world";
import { ClassMark } from "@/components/country/ClassMark";
import { CountryBand } from "@/components/country/CountryBand";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Notice } from "@/components/editorial/Notice";
import { PageSection } from "@/components/editorial/PageSection";
import { PhoneFold } from "@/components/editorial/PhoneFold";
import { SourceComparison } from "@/components/sources/SourceComparison";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine, SourceNotes } from "@/components/sources/SourceNotes";
import { atlasLayerEdition, regimeYearWords } from "@/lib/atlas/layer-edition";
import { formatChartDate, formatChartValue } from "@/lib/charts/format";
import { REGIME_CLASSES } from "@/lib/charts/palette";
import { MISSING_CLASSES_NOTE, regimeAnchor, REGIME_DEFINITIONS, REGIME_PAPER } from "@/lib/country/regime-definitions";
import { NO_REGIME_CLASS, regimeMark } from "@/lib/country/regime-mark";
import { CIA_FACTBOOK_RETRIEVED_AT, sourceLabel } from "@/lib/data/sources";
import { countReferenceJurisdictions } from "@/lib/db/queries-jurisdictions";
import { calendarDate } from "@/lib/elections/date-status";
import { EVIDENCE_MEASURES } from "@/lib/governance-evidence/measures";
import { withNamedFinding } from "@/lib/home/example-rule";
import { loadHome, type HomeData, type HomeState } from "@/lib/home/load";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { CALCULATION_NOTES, createSourceNotes, type PublisherSource } from "@/lib/provenance/source-notes";
import { plural } from "@/lib/text/plural";
import { HomeBeeswarm, HomeElectionCalendar, HomeIndicatorPanels, HomeMeasureRows } from "./HomeCharts";
import { HomeSourcesFold } from "./HomeSourcesFold";

/** Recent office changes shown inside the World leaders box. */
const FIRST_ARRIVALS = 4;

/** The six sections of every country's Factbook page, tied to its anchors. */
const COUNTRY_GUIDE_SECTIONS = [
  { id: "power", label: "Government", note: "Executive offices, cabinet, and courts" },
  { id: "legislature", label: "Legislature", note: "Party seats and majority threshold" },
  { id: "elections", label: "Elections", note: "Past results, voting rules, and next vote" },
  { id: "evidence", label: "Evidence and history", note: "Multi-year publisher indicators" },
  { id: "differ", label: "Where sources differ", note: "Reconciliation across publishers" },
  { id: "factbook", label: "Almanac", note: "Geography, people, economy, and sources" },
] as const;

/** The Factbook is read in one edition, so its uses on the page share one note. */
const factNoteKey = (sourceId: string) => (sourceId === "cia_factbook" ? sourceId : `fact-${sourceId}`);

/** Median of a non-empty numeric list, for concise figure headlines. */
function medianOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Every publisher the page may cite. Each is numbered when it is first cited. */
function publishersOf({
  layers,
  example,
  rankingDots,
  evidencePreview,
  leadersReadAt,
  wikidataElectionsReadAt,
  termsReadAt,
}: HomeData) {
  const fromPanel = Object.fromEntries(
    (example?.panel.rows ?? []).map((row): [string, PublisherSource] => [
      factNoteKey(row.sourceId),
      {
        source: row.sourceId,
        name: row.publisher,
        edition: row.edition ? row.edition.charAt(0).toUpperCase() + row.edition.slice(1) : `Figure for ${row.when}`,
        retrievedAt: example!.panel.canonicalRetrievedAt,
        url: row.pageUrl ?? undefined,
      },
    ]),
  );

  const rankingEntry: Record<string, PublisherSource> = rankingDots.sourceId
    ? {
        ranking: {
          source: rankingDots.sourceId,
          name: sourceLabel(rankingDots.sourceId),
          edition: "Current record",
          retrievedAt: rankingDots.retrievedAt,
        },
      }
    : {};

  const evidenceYear = evidencePreview?.year ?? 2024;

  return {
    ...fromPanel,
    ...rankingEntry,
    vdem: {
      source: "vdem",
      name: "V-Dem, Regimes of the World & Liberal Democracy Index",
      edition: atlasLayerEdition(layers.regime),
      retrievedAt: layers.regime.lastSyncedAt,
      url: layers.regime.sourceUrl ?? undefined,
    },
    income: {
      source: "world_bank",
      name: "World Bank, income groups",
      edition: atlasLayerEdition(layers.income),
      retrievedAt: layers.income.lastSyncedAt,
      url: "https://datahelpdesk.worldbank.org/knowledgebase/articles/906519",
    },
    constitute: {
      source: "constitute_project",
      name: "Constitute Project",
      edition: "National constitutions in English",
      retrievedAt: null,
      url: "https://www.constituteproject.org/",
    },
    wgi: {
      source: "worldbank_wgi",
      name: "World Bank, Worldwide Governance Indicators",
      edition: `Frozen evidence release (${evidenceYear})`,
      retrievedAt: null,
      url: "https://www.worldbank.org/en/publication/worldwide-governance-indicators",
    },
    ti: {
      source: "transparency_intl",
      name: "Transparency International, Corruption Perceptions Index",
      edition: `Frozen evidence release (${evidenceYear})`,
      retrievedAt: null,
      url: "https://www.transparency.org/en/cpi",
    },
    leaders: {
      source: "wikidata",
      name: "Wikidata, officeholders",
      edition: "Current record",
      retrievedAt: leadersReadAt,
      url: "https://www.wikidata.org/",
    },
    wikidata: {
      source: "wikidata",
      name: "Wikidata, elections",
      edition: "Current record",
      retrievedAt: wikidataElectionsReadAt,
      url: "https://www.wikidata.org/",
    },
    terms: {
      source: "ipu_parline",
      name: "IPU Parline, last elections and length of terms",
      edition: "Current record",
      retrievedAt: termsReadAt,
      url: "https://data.ipu.org/",
    },
    cia_factbook: {
      source: "cia_factbook",
      name: "CIA World Factbook",
      edition: "Archived edition of January 2026",
      retrievedAt: CIA_FACTBOOK_RETRIEVED_AT,
      url: "https://github.com/factbook/factbook.json",
    },
  } satisfies Record<string, PublisherSource>;
}

const CALCULATIONS = {
  classes: "Civica counted the sovereign states in each regime and income class.",
  median: "Civica calculated the median across the states with a recorded figure.",
  gap: CALCULATION_NOTES.gap,
  due: "Civica added the length of a term to the last election to find the year the next one is due.",
};

/** A country's name with the mark of its regime class. */
function Marked({ country: { name, slug, regime } }: { country: Pick<HomeState, "name" | "slug" | "regime"> }) {
  const classed = regimeMark(regime);
  return (
    <span className="marked-country">
      <ClassMark color={classed?.color ?? null} round={classed?.round} />
      <Link href={`/country/${slug}`} prefetch={false}>{name}</Link>
      <span className="sr-only">, {classed ? classed.label : NO_REGIME_CLASS}</span>
    </span>
  );
}

export async function HomeGrid() {
  const today = calendarDate(new Date());
  let catalogCount: number | null = null;
  let data: HomeData | null = null;
  let catalogAvailable = true;
  try {
    [catalogCount, data] = await Promise.all([countReferenceJurisdictions(), loadHome(today)]);
  } catch (error) {
    // A failed read aborts the cached render (PLT-033).
    rethrowDatabaseFailure(error);
    catalogAvailable = false;
  }

  return (
    <div className="page home">
      {data ? (
        <HomeSections data={data} catalogCount={catalogCount} />
      ) : (
        <section className="home-opening" aria-labelledby="home-title">
          <h1 id="home-title" className="page-header__title">How every country is governed</h1>
          <p className="home-atlas__lede">
            Civica Atlas is a free, independent reference on how every country is governed: who holds power, how they were chosen, what the constitution says, and where each fact comes from.
          </p>
          <CountrySearchCombobox placeholder="Find a country" ariaLabel="Search countries and areas" />
          {catalogAvailable ? null : (
            <Notice tone="warning">
              The country catalog is temporarily unavailable. Civica is not
              treating this as a zero-country atlas.
            </Notice>
          )}
          <AboutBand catalogCount={null} posts={[]} />
        </section>
      )}
    </div>
  );
}

/** Exported for unit rendering tests of the homepage layout without a database. */
export function HomeSections({ data, catalogCount }: { data: HomeData; catalogCount: number | null }) {
  const {
    states,
    layers,
    example,
    lookupBand,
    compareLines,
    calendarPreview,
    constitutionDots,
    rankingDots,
    evidencePreview,
    anatomyMain,
    anatomyOthers,
    votes,
    newInOffice,
    recordPosts,
  } = data;
  const notes = createSourceNotes({ publishers: publishersOf(data) as Record<string, PublisherSource>, calculations: CALCULATIONS });

  // Cited in reading order down the page.
  const opening = {
    regime: notes.cite("vdem"),
    income: notes.cite("income"),
    counted: notes.cite("classes"),
  };
  const compareNotes = compareLines ? notes.cite("vdem") : [];
  const voteNotes = notes.cite("wikidata", "cia_factbook", ...(votes.yearOnly.length > 0 ? (["terms", "due"] as const) : []));
  const arrived = notes.cite("leaders");
  const constitutionNotes = constitutionDots.dated.length > 1 ? notes.cite("constitute", "median") : [];
  const rankingNotes = rankingDots.values.length > 1 ? notes.cite(...(rankingDots.sourceId ? (["ranking", "median"] as const) : (["median"] as const))) : [];
  const evidenceNotes = evidencePreview ? notes.cite("vdem", "wgi", "ti") : [];
  const compared = example ? notes.cite(...new Set(example.panel.rows.map(({ sourceId }) => factNoteKey(sourceId))), "gap") : [];
  const gap = notes.cite("gap");
  const listed = notes.list();

  const classYear = `The mark beside a country is V-Dem’s regime class for ${regimeYearWords(layers.regime)}.`;
  const namedPanel = example ? withNamedFinding(example.panel, example.country.name) : null;

  const constitutionMedian = constitutionDots.dated.length > 1 ? medianOf(constitutionDots.dated.map(({ value }) => value)) : null;
  const rankingMedian = rankingDots.values.length > 1 ? medianOf(rankingDots.values.map(({ value }) => value)) : null;

  const evidenceMeasures: Measure[] = evidencePreview
    ? evidencePreview.rows.flatMap(({ id, value, interval }): Measure[] => {
        const meta = EVIDENCE_MEASURES.find((each) => each.id === id);
        if (!meta) return [];
        return [
          {
            id: meta.id,
            label: meta.name,
            publisher: `${meta.publisher}, ${evidencePreview.year}`,
            scale: meta.scale,
            estimates: [
              {
                id: evidencePreview.country.slug,
                label: evidencePreview.country.name,
                value,
                ...(interval ? { interval } : null),
              },
            ],
          },
        ];
      })
    : [];

  return (
    <>
      {/* 1. Opening: what Civica Atlas is, country search, and the world tile map */}
      {/* PROVENANCE_COVERAGE: home.records */}
      <section className="home-atlas" aria-labelledby="home-title">
        <StateTiles
          arrival="on-load"
          states={states.map(({ iso3, name, slug }) => ({ iso3, name, href: `/country/${slug}` }))}
          layers={[
            regimeLayer({
              values: Object.fromEntries(states.map(({ iso3, regime }) => [iso3, regime])),
              source: (
                <>
                  V-Dem, {regimeYearWords(layers.regime)}.
                  <SourceMark notes={opening.regime} />
                  <SourceMark notes={opening.counted} />
                  <Disclosure look="line" summary="What the classes mean">
                    <p>
                      {atlasLayerEdition(layers.regime)}. Round marks denote the classes <span className="nowrap">V-Dem</span> classifies as democracies; square marks denote autocracies. {MISSING_CLASSES_NOTE}
                    </p>
                    {REGIME_CLASSES.map(({ key, label, color }) => (
                      <p key={key}>
                        <ClassMark color={color} round={regimeMark(key)?.round} />{" "}
                        <Link href={`/glossary#${regimeAnchor(key)}`} prefetch={false}>{label}</Link>. {REGIME_DEFINITIONS[key]}
                      </p>
                    ))}
                    <p>
                      Summarised from <a href={REGIME_PAPER.url} rel="external noreferrer">V-Dem’s published definitions</a>. These classes are categories, not grades.
                    </p>
                  </Disclosure>
                </>
              ),
            }),
            incomeLayer({
              values: Object.fromEntries(states.map(({ iso3, income }) => [iso3, income])),
              source: (
                <>
                  World Bank, {atlasLayerEdition(layers.income)}.
                  <SourceMark notes={opening.income} />
                  <SourceMark notes={opening.counted} />
                </>
              ),
            }),
          ]}
        >
          <h1 id="home-title" className="page-header__title">How every country is governed</h1>
          <p className="home-atlas__lede">
            Civica Atlas is a free, independent reference on how every country is governed: who holds power, how they were chosen, what the constitution says, and where each fact comes from. Select any tile to open a country.
          </p>
        </StateTiles>
      </section>

      {/* 2. What you can look up: seven live previews across three grid rows */}
      <PageSection
        id="lookup"
        title="What you can look up"
        lead={<p>Seven ways into the atlas. Each preview is drawn from the live data on the page it opens.</p>}
      >
        <div className="lookup-grid">
          {/* Row 1: Look up a country + Compare countries */}
          <div className="lookup-row lookup-row--lead">
            <article className="lookup-box">
              <div className="lookup-box__body">
                <div className="lookup-box__head">
                  <h3><Link href="/country" className="lookup-box__lead">Look up a country</Link></h3>
                  <p>
                    See who governs a country, who sits in its parliament, and when it votes next, with provenance (the publisher, date, and reuse terms) attached to every figure.
                  </p>
                </div>
                {lookupBand ? (
                  <div className="lookup-preview lookup-preview--band" aria-hidden="true">
                    <CountryBand name={lookupBand.name} nameAs="p" breadcrumbs={[]} art={lookupBand.art} />
                  </div>
                ) : null}
              </div>
              <div className="lookup-links">
                <Link href="/atlas">World map</Link>
                <Link href="/organizations">Organizations</Link>
              </div>
            </article>

            <div className="lookup-phone-cell">
              <PhoneFold summary="Compare two countries side by side">
                <article className="lookup-box">
                  <div className="lookup-box__body">
                    <div className="lookup-box__head">
                      <h3><Link href="/compare" className="lookup-box__lead">Compare countries</Link></h3>
                      <p>
                        Place two or three countries side by side across legislatures, elections, and multi-year indicators so differences in scale and timing appear together.
                      </p>
                    </div>
                    {compareLines ? (
                      <div className="lookup-preview lookup-preview--compact">
                        <HomeIndicatorPanels
                          headingLevel={4}
                          title={`${compareLines.countries[0].name} and ${compareLines.countries[1].name}, ${compareLines.years[0]} to ${compareLines.years[1]}`}
                          description={null}
                          about={<p>V-Dem Liberal Democracy Index on its full 0 to 1 scale, where higher values mean stronger liberal-democratic institutions.</p>}
                          source={<SourceLine notes={compareNotes} showCalculations={false} />}
                          countries={compareLines.countries.map(({ slug, name }) => ({ key: slug, label: name }))}
                          years={compareLines.years}
                          panels={[
                            {
                              id: "vdem-libdem",
                              measure: "Liberal democracy",
                              publisher: "V-Dem, via Our World in Data",
                              range: [0, 1],
                              reading: "Higher means more liberal-democratic",
                              format: { digits: 2 },
                              values: compareLines.values,
                            },
                          ]}
                        />
                      </div>
                    ) : null}
                  </div>
                  {compareLines ? (
                    <div className="lookup-links">
                      <Link href={`/compare?c=${compareLines.countries[0].slug}&c=${compareLines.countries[1].slug}`}>
                        {compareLines.countries[0].name} vs. {compareLines.countries[1].name}
                      </Link>
                    </div>
                  ) : null}
                </article>
              </PhoneFold>
            </div>
          </div>

          <div className="lookup-more">
            <PhoneFold summary="More to look up: elections, leaders, constitutions, rankings, and evidence">
              {/* Row 2: Elections + World leaders */}
              <div className="lookup-row lookup-row--asymmetric">
                <article className="lookup-box">
                  <div className="lookup-box__body">
                    <div className="lookup-box__head">
                      <h3><Link href="/elections" className="lookup-box__lead">Elections</Link></h3>
                      <p>
                        Follow upcoming national elections, see which dates are confirmed or estimated, and compare how different electoral systems turn votes into seats.
                      </p>
                    </div>
                    {calendarPreview ? (
                      <div className="lookup-preview lookup-preview--compact">
                        <HomeElectionCalendar
                          headingLevel={4}
                          title={`${plural(calendarPreview.contests.length, "national vote")} in the next three months`}
                          description={null}
                          about={
                            <>
                              <p>Each cell is one month; marks distinguish contests with a recorded day from those known only by month.</p>
                              <p>The CIA World Factbook was archived in January 2026, so dates moved since then do not appear in it. Where no publisher sets a date, Civica estimates the year from the previous term length.</p>
                            </>
                          }
                          source={<SourceLine notes={voteNotes} showCalculations={false} />}
                          contests={calendarPreview.contests}
                          from={calendarPreview.from}
                          to={calendarPreview.to}
                          outside="table"
                        />
                      </div>
                    ) : null}
                  </div>
                  <div className="lookup-links">
                    <Link href="/elections/systems">Electoral systems</Link>
                    <Link href="/parties">Parties</Link>
                  </div>
                </article>

                <article className="lookup-box">
                  <div className="lookup-box__body">
                    <div className="lookup-box__head">
                      <h3><Link href="/leaders" className="lookup-box__lead">World leaders</Link></h3>
                      <p>
                        Check who serves as head of state and head of government across sovereign states, and when they took office.
                      </p>
                    </div>
                    {newInOffice.length > 0 ? (
                      <div className="lookup-preview">
                        <p className="lookup-leaders__title">Latest changes in office</p>
                        <Arrivals people={newInOffice.slice(0, FIRST_ARRIVALS)} />
                        <div className="lookup-leaders__foot">
                          <SourceLine notes={arrived} about={<p>{classYear}</p>} aboutLabel="About regime marks" />
                        </div>
                      </div>
                    ) : null}
                  </div>
                </article>
              </div>

              {/* Row 3: Constitutions, Rankings and living conditions, Check the evidence in thirds */}
              <div className="lookup-row lookup-row--thirds">
                <article className="lookup-box">
                  <div className="lookup-box__body">
                    <div className="lookup-box__head">
                      <h3><Link href="/constitution" className="lookup-box__lead">Constitutions</Link></h3>
                      <p>
                        Read national constitutions in full, compare clauses across countries by topic, and trace when each text was enacted or amended.
                      </p>
                    </div>
                    {constitutionDots.dated.length > 1 && constitutionMedian !== null ? (
                      <div className="lookup-preview lookup-preview--compact">
                        <HomeBeeswarm
                          headingLevel={4}
                          title={`Median enactment year is ${constitutionMedian}`}
                          description={null}
                          about={
                            <>
                              <p>Each mark is one national constitution at the year it was enacted. Height only keeps the marks apart.</p>
                              <p>Civica calculated the median across dated constitutions; texts without a single enactment year are left out.</p>
                            </>
                          }
                          source={<SourceLine notes={constitutionNotes} showCalculations={false} />}
                          measure="Year enacted"
                          format={{ year: true }}
                          radius={2.5}
                          values={constitutionDots.dated}
                          population={{ count: constitutionDots.total, name: "constitutions" }}
                          table={{ href: "/constitution", label: "Show as a table" }}
                        />
                      </div>
                    ) : null}
                  </div>
                  <div className="lookup-links">
                    <Link href="/constitution/search">Search texts</Link>
                  </div>
                </article>

                <article className="lookup-box">
                  <div className="lookup-box__body">
                    <div className="lookup-box__head">
                      <h3><Link href="/rankings" className="lookup-box__lead">Rankings and living conditions</Link></h3>
                      <p>
                        Compare countries across demographic, economic, and living-conditions indicators while keeping each publisher’s own units and scale intact.
                      </p>
                    </div>
                    {rankingDots.values.length > 1 && rankingMedian !== null ? (
                      <div className="lookup-preview lookup-preview--compact">
                        <HomeBeeswarm
                          headingLevel={4}
                          title={`Median life expectancy at birth is ${formatChartValue(rankingMedian, { maxDigits: 1 })} years`}
                          description={null}
                          about={
                            <>
                              <p>Each mark is one sovereign state on the publisher’s reported figure. Height only keeps the marks apart.</p>
                              <p>Civica calculated the median across sovereign states with a reported figure.</p>
                            </>
                          }
                          source={<SourceLine notes={rankingNotes} showCalculations={false} />}
                          measure="Life expectancy at birth, years"
                          format={{ maxDigits: 1, unit: "years" }}
                          radius={2.5}
                          values={rankingDots.values}
                          population={{ count: rankingDots.populationCount, name: "sovereign states" }}
                          table={{ href: "/rankings", label: "Show as a table" }}
                        />
                      </div>
                    ) : null}
                  </div>
                  <div className="lookup-links">
                    <Link href="/civica-conditions">Living conditions</Link>
                  </div>
                </article>

                <article className="lookup-box">
                  <div className="lookup-box__body">
                    <div className="lookup-box__head">
                      <h3><Link href="/governance-evidence" className="lookup-box__lead">Check the evidence</Link></h3>
                      {/* PUBLIC_CLAIM: home.secondary-research */}
                      <p>
                        Compare how established research groups measure democracy, rights, and the rule of law on each publisher’s own scale, with published uncertainty intervals and without combining them into a single Civica score.
                      </p>
                    </div>
                    {evidencePreview && evidenceMeasures.length > 0 ? (
                      <div className="lookup-preview lookup-preview--compact">
                        <HomeMeasureRows
                          headingLevel={4}
                          title={`Three publishers on ${evidencePreview.country.name}, each on its own scale`}
                          description={null}
                          about={<p>Estimates and published uncertainty intervals for {evidencePreview.year}. Each publisher keeps its own scale and range.</p>}
                          source={<SourceLine notes={evidenceNotes} showCalculations={false} />}
                          intervalName="Publisher’s interval"
                          measures={evidenceMeasures}
                        />
                      </div>
                    ) : null}
                  </div>
                  <div className="lookup-links">
                    <Link href="/methodology/approach">Methodology</Link>
                  </div>
                </article>
              </div>
            </PhoneFold>
          </div>
        </div>
      </PageSection>

      {/* 3. What is on a country page: real header without breadcrumbs, three tabs, six short labels, and three more headers */}
      <PageSection
        id="inside-a-country"
        title="What is on a country page"
        lead={<p>Every country follows the same structure across three tabs: Factbook, Among all states, and Constitution, so institutions, comparisons, and primary texts stay in predictable places.</p>}
      >
        {/* PROVENANCE_COVERAGE: home.country-card */}
        {anatomyMain ? (
          <div className="country-showcase">
            <div className="country-showcase__band">
              <CountryBand
                name={anatomyMain.name}
                nameAs="p"
                breadcrumbs={[]}
                art={anatomyMain.art}
                note={anatomyMain.note ? `${anatomyMain.note.words}. ${anatomyMain.note.source}` : undefined}
              />
            </div>

            <nav className="country-showcase__pages" aria-label={`Example tabs on ${anatomyMain.name}’s country page`}>
              <IntentLink href={`/country/${anatomyMain.slug}`} className="country-showcase__page country-showcase__page--active">
                <b>Factbook</b>
                <span>Who governs, parliament, elections, sources</span>
              </IntentLink>
              <IntentLink href={`/country/${anatomyMain.slug}/civica-data`} className="country-showcase__page">
                <b>Among all states</b>
                <span>Rankings, conditions, bills, downloads</span>
              </IntentLink>
              <IntentLink href={`/country/${anatomyMain.slug}/constitution`} className="country-showcase__page">
                <b>Constitution</b>
                <span>Full text, topics, amendments</span>
              </IntentLink>
            </nav>

            <PhoneFold summary={`Six sections inside ${anatomyMain.name}’s Factbook`}>
              <ul className="country-showcase__sections">
                {COUNTRY_GUIDE_SECTIONS.map(({ id, label, note }) => (
                  <li key={id}>
                    <IntentLink href={`/country/${anatomyMain.slug}#${id}`}>
                      <b>{label}</b>
                      <span>{note}</span>
                    </IntentLink>
                  </li>
                ))}
              </ul>
            </PhoneFold>
          </div>
        ) : null}

        {anatomyOthers.length > 0 ? (
          <div className="country-others">
            <p className="country-others__label">Open another country page</p>
            <ul className="country-others__grid">
              {anatomyOthers.map((country) => (
                <li key={country.slug} className="country-others__card">
                  <div className="country-others__band" aria-hidden="true">
                    <CountryBand name={country.name} nameAs="p" breadcrumbs={[]} art={country.art} />
                  </div>
                  <IntentLink href={`/country/${country.slug}`} className="country-others__link">
                    <span className="sr-only">Open {country.name}</span>
                  </IntentLink>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </PageSection>

      {/* 4. Where the facts come from: one worked example chosen by a written rule */}
      {example && namedPanel ? (
        <PageSection
          id="sources-differ"
          title="Where the facts come from"
          lead={
            <p>
              Publishers often report different figures for the same country and year, because their definitions, censuses, and revision dates differ. We show every figure we collect, choose one by a written rule, and say why. We call this reconciliation.
            </p>
          }
        >
          <p className="home-example-label">
            Example: <IntentLink href={`/country/${example.country.slug}`}>{example.country.name}</IntentLink>, population. Selected from widely known states where multiple publishers report differing figures for the same year.
          </p>
          <SourceComparison
            panel={namedPanel}
            size="figure"
            place={example.country.name}
            gapMark={<SourceMark notes={gap} />}
            source={<SourceLine notes={compared} showCalculations={false} />}
          />
        </PageSection>
      ) : null}

      {/* 5. Who makes Civica and how to use it */}
      <AboutBand catalogCount={catalogCount} posts={recordPosts} />

      {/* Sources: one press away on both desktop and mobile, opened automatically by any source card or footnote mark */}
      <section id="sources" className="home-sources-section" aria-label="Sources">
        <HomeSourcesFold meta={`${plural(listed.publishers.length, "publisher")}, ${plural(listed.calculations.length, "calculation")}`}>
          <SourceNotes notes={listed} />
        </HomeSourcesFold>
      </section>
    </>
  );
}

function AboutBand({ catalogCount, posts }: { catalogCount: number | null; posts: HomeData["recordPosts"] }) {
  return (
    <section id="holds" className="home-about" aria-labelledby="home-about-title">
      <div className="home-about__col">
        <h2 id="home-about-title">About Civica</h2>
        {/* PUBLIC_CLAIM: home.visible-positioning */}
        <p>
          Civica Atlas is an independent, nonpartisan reference on how every country is governed, built on published records from named sources.
          {/* PROVENANCE_COVERAGE: home.catalog-count */}
          {catalogCount ? ` It covers ${catalogCount} countries and territories.` : null}
          {" "}Every page is free to read, with no advertising or paywalls.
        </p>
        <div className="lookup-links">
          <Link href="/about">About and funding</Link>
          <Link href="/contact">Contact</Link>
        </div>
      </div>

      <div className="home-about__col">
        <h3>Using the data</h3>
        <ul className="home-utility-list">
          <li><Link href="/methodology/approach">How to cite and methods</Link></li>
          <li><Link href="/licensing">Downloads and licensing</Link></li>
          <li><Link href="/api-docs">API documentation</Link></li>
          <li><Link href="/report-data-issue">Report a data issue</Link></li>
        </ul>
      </div>

      <div className="home-about__col">
        <h3>The Record</h3>
        {posts.length > 0 ? (
          <ul className="home-record-list">
            {posts.map(({ slug, title, date }) => (
              <li key={slug}>
                <Link href={`/blog/${slug}`}>{title}</Link>
                {date ? <time dateTime={date}>{formatChartDate(date)}</time> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p>Essays on government and the evidence behind it.</p>
        )}
        <div className="lookup-links">
          <Link href="/blog">All pieces in The Record</Link>
        </div>
      </div>
    </section>
  );
}

function Arrivals({ people }: { people: HomeData["newInOffice"] }) {
  return (
    <ul className="arrivals">
      {people.map(({ id, name, office, country, start, regime }) => (
        <li key={id}>
          <b>{name}</b>
          <time dateTime={String(start)}>{formatChartDate(start)}</time>
          <Marked country={{ ...country, regime }} />
          <span>{office}</span>
        </li>
      ))}
    </ul>
  );
}
