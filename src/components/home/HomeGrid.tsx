import Link from "next/link";
import { IntentLink } from "@/components/IntentLink";

import { ClassMark } from "@/components/country/ClassMark";
import { AmountBars, PartsBar, SeatStrip } from "@/components/charts/inline";
import { readChamber } from "@/components/charts/power/chamber";
import { incomeLayer, regimeLayer, StateTiles } from "@/components/charts/world";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Notice } from "@/components/editorial/Notice";
import { PageSection } from "@/components/editorial/PageSection";
import { PhoneFold } from "@/components/editorial/PhoneFold";
import { SourceComparison } from "@/components/sources/SourceComparison";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine, SourceNotes } from "@/components/sources/SourceNotes";
import { atlasLayerEdition, regimeYearWords } from "@/lib/atlas/layer-edition";
import { formatChartDate, formatChartValue } from "@/lib/charts/format";
import { CHART_CATEGORICAL, REGIME_CLASSES } from "@/lib/charts/palette";
import { MISSING_CLASSES_NOTE, regimeAnchor, REGIME_DEFINITIONS, REGIME_PAPER } from "@/lib/country/regime-definitions";
import { NO_REGIME_CLASS, regimeMark } from "@/lib/country/regime-mark";
import { CIA_FACTBOOK_RETRIEVED_AT, sourceLabel } from "@/lib/data/sources";
import { countReferenceJurisdictions } from "@/lib/db/queries-jurisdictions";
import { calendarDate } from "@/lib/elections/date-status";
import { type NextVote } from "@/lib/elections/next-votes";
import { loadHome, type FactBarRow, type HomeData, type HomeState } from "@/lib/home/load";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { CALCULATION_NOTES, createSourceNotes, type PublisherSource } from "@/lib/provenance/source-notes";
import { plural } from "@/lib/text/plural";
import { HomeSourcesFold } from "./HomeSourcesFold";

/** Votes shown before linking to the full calendar. */
const FIRST_VOTES = 3;
/** Recent office changes shown before linking to the full directory. */
const FIRST_ARRIVALS = 4;
/** Countries offered as direct entry points to a country page. */
const SAMPLE_COUNTRIES = [
  { slug: "brazil", name: "Brazil" },
  { slug: "germany", name: "Germany" },
  { slug: "japan", name: "Japan" },
] as const;

/** The Factbook is read in one edition, so its uses on the page share one note. */
const factNoteKey = (sourceId: string) => (sourceId === "cia_factbook" ? sourceId : `fact-${sourceId}`);

/** Shared year label when all rows come from the same year, or null when years vary. */
function sharedYear(rows: readonly { year: number | null }[]): number | null {
  const years = [...new Set(rows.map(({ year }) => year).filter((y): y is number => y !== null))];
  return years.length === 1 ? years[0] : null;
}

/** Every publisher the page may cite. Each is numbered when it is first cited. */
function publishersOf({
  layers,
  example,
  compareSample,
  conditionsSample,
  specimenChamber,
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
  const fromBars = Object.fromEntries(
    [...compareSample, ...conditionsSample].map((row): [string, PublisherSource] => [
      factNoteKey(row.sourceId),
      {
        source: row.sourceId,
        name: row.publisher,
        edition: row.year ? `Figure for ${row.year}` : "Current record",
        retrievedAt: row.retrievedAt,
      },
    ]),
  );
  const chamberEntry: Record<string, PublisherSource> = specimenChamber?.source
    ? {
        [`seats-${specimenChamber.source.id}`]: {
          source: specimenChamber.source.id,
          name: `${sourceLabel(specimenChamber.source.id)}, seats by party`,
          edition: "Current record",
          retrievedAt: specimenChamber.source.retrievedAt,
          url: specimenChamber.source.id === "ipu_parline" ? "https://data.ipu.org/" : undefined,
        },
      }
    : {};

  return {
    ...fromBars,
    ...fromPanel,
    ...chamberEntry,
    vdem: {
      source: "vdem",
      name: "V-Dem, Regimes of the World",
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
      edition: "Indexed constitutions",
      retrievedAt: null,
      url: "https://www.constituteproject.org/",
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
  classes: "Civica counted the sovereign states in each class and region.",
  constitutions: "Civica grouped indexed constitutions by enactment year.",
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

/** Unique publisher note keys across a short list of reconciled bar rows. */
const barSourceKeys = (rows: readonly FactBarRow[]) => [...new Set(rows.map(({ sourceId }) => factNoteKey(sourceId)))];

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
            A free, independent reference on who holds power, how leaders are elected, what constitutions say, and where every fact comes from.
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
  const { states, regions, layers, example, compareSample, conditionsSample, constitutions, specimenChamber, votes, newInOffice, recordPosts } = data;
  const notes = createSourceNotes({ publishers: publishersOf(data) as Record<string, PublisherSource>, calculations: CALCULATIONS });

  // Cited in reading order down the page.
  const opening = {
    regime: notes.cite("vdem"),
    income: notes.cite("income"),
    counted: notes.cite("classes"),
  };
  const compareNotes = compareSample.length > 0 ? notes.cite(...barSourceKeys(compareSample)) : [];
  const voteNotes = notes.cite("wikidata", "cia_factbook", ...(votes.yearOnly.length > 0 ? (["terms", "due"] as const) : []));
  const constitutionNotes = constitutions.dated > 0 ? notes.cite("constitute", "constitutions") : [];
  const conditionsNotes = conditionsSample.length > 0 ? notes.cite(...barSourceKeys(conditionsSample)) : [];
  const specimenNotes = specimenChamber?.source ? notes.cite(`seats-${specimenChamber.source.id}`) : [];
  const compared = example ? notes.cite(...new Set(example.panel.rows.map(({ sourceId }) => factNoteKey(sourceId))), "gap") : [];
  const gap = notes.cite("gap");
  const arrived = notes.cite("leaders");
  const listed = notes.list();

  const settled = votes.dated.filter(({ unconfirmed }) => !unconfirmed);
  const totalUpcoming = settled.length + votes.yearOnly.length;
  const totalRegions = regions.reduce((sum, { count }) => sum + count, 0);
  const classYear = `The mark beside a country is V-Dem’s class for ${regimeYearWords(layers.regime)}.`;
  const specimenReading = specimenChamber ? readChamber(specimenChamber.reading) : null;
  const compareYear = sharedYear(compareSample);
  const conditionsYear = sharedYear(conditionsSample);

  return (
    <>
      {/* 1. Opening: plain definition, country search, and the world tile map */}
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
                      {atlasLayerEdition(layers.regime)}. Round marks are the classes <span className="nowrap">V-Dem</span> calls democracies; square marks are autocracies. {MISSING_CLASSES_NOTE}
                    </p>
                    {REGIME_CLASSES.map(({ key, label, color }) => (
                      <p key={key}>
                        <ClassMark color={color} round={regimeMark(key)?.round} />{" "}
                        <Link href={`/glossary#${regimeAnchor(key)}`} prefetch={false}>{label}</Link>. {REGIME_DEFINITIONS[key]}
                      </p>
                    ))}
                    <p>
                      In Civica’s words, after <a href={REGIME_PAPER.url} rel="external noreferrer">V-Dem’s own definitions</a>. The classes are names, not grades.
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
            A free, independent reference on who holds power, how leaders are elected, what constitutions say, and where every fact comes from. Select any tile to open a country.
          </p>
        </StateTiles>
      </section>

      {/* 2. What you can look up: six reader-goal modules, each with a small real data picture */}
      <PageSection
        id="lookup"
        title="What you can look up"
        lead={<p>Start with what you want to check. Each part opens live records with their publisher and year.</p>}
      >
        <div className="lookup-matrix">
          <div className="lookup-row lookup-row--lead">
            <article className="lookup-cell">
              <h3><Link href="/country">Look up a country</Link></h3>
              <p>Institutional profiles for sovereign states and territories: branches of power, parliament seats, elections, and source trails.</p>
              {totalRegions > 0 ? (
                <div className="lookup-visual">
                  <p className="lookup-caption">
                    Sovereign states by region ({formatChartValue(totalRegions)})
                    <SourceMark notes={opening.counted} />
                  </p>
                  <PartsBar
                    whole={totalRegions}
                    parts={regions.map(({ region, count }, i) => ({
                      name: region,
                      value: count,
                      text: formatChartValue(count),
                      color: CHART_CATEGORICAL[i % CHART_CATEGORICAL.length],
                    }))}
                  />
                </div>
              ) : null}
              <div className="lookup-links">
                <Link href="/country">Countries</Link>
                <Link href="/atlas">World map</Link>
                <Link href="/organizations">Organizations</Link>
              </div>
            </article>

            <article className="lookup-cell">
              <h3><Link href="/compare">Compare countries</Link></h3>
              <p>Place two or three countries side by side across offices, legislatures, elections, and multi-year indicators.</p>
              {compareSample.length > 0 ? (
                <div className="lookup-visual">
                  <p className="lookup-caption">
                    Example: population{compareYear ? `, ${compareYear}` : ""}
                    <SourceMark notes={compareNotes} />
                  </p>
                  <AmountBars
                    rows={compareSample.map(({ name, value, display, year }) => ({
                      name: compareYear || !year ? name : `${name} (${year})`,
                      value,
                      text: display,
                    }))}
                    color={CHART_CATEGORICAL[0]}
                  />
                </div>
              ) : null}
              <div className="lookup-links">
                <Link href="/compare">Compare countries</Link>
                {compareSample.length >= 2 ? (
                  <Link href={`/compare?${compareSample.map(({ slug }) => `c=${encodeURIComponent(slug)}`).join("&")}`}>
                    Open this example
                  </Link>
                ) : null}
              </div>
            </article>
          </div>

          <div className="lookup-more">
            <PhoneFold summary="More to look up: elections, constitutions, rankings, and conditions">
              <div className="lookup-row lookup-row--medium">
                <article className="lookup-cell">
                  <h3><Link href="/elections">Elections and leaders</Link></h3>
                  <p>Upcoming national elections, voting systems, political parties, and current heads of state and government.</p>
                  {totalUpcoming > 0 ? (
                    <div className="lookup-visual">
                      <p className="lookup-caption">
                        National votes tracked through {votes.until}
                        <SourceMark notes={voteNotes} />
                      </p>
                      <PartsBar
                        whole={totalUpcoming}
                        parts={[
                          { name: "Dated or expected", value: settled.length, text: formatChartValue(settled.length), color: CHART_CATEGORICAL[0] },
                          ...(votes.yearOnly.length > 0
                            ? [{ name: "Year due on record", value: votes.yearOnly.length, text: formatChartValue(votes.yearOnly.length), color: CHART_CATEGORICAL[3] }]
                            : []),
                        ]}
                      />
                    </div>
                  ) : null}
                  <div className="lookup-links">
                    <Link href="/elections">Elections</Link>
                    <Link href="/leaders">World leaders</Link>
                    <Link href="/parties">Parties</Link>
                  </div>
                </article>

                <article className="lookup-cell">
                  <h3><Link href="/constitution">Constitutions</Link></h3>
                  <p>Full indexed constitutional texts searchable by topic, rights, and amendment history.</p>
                  {constitutions.dated > 0 ? (
                    <div className="lookup-visual">
                      <p className="lookup-caption">
                        Indexed constitutions by enactment year
                        <SourceMark notes={constitutionNotes} />
                      </p>
                      <AmountBars
                        stacked
                        rows={[
                          { name: "1990 or later", value: constitutions.modern, text: formatChartValue(constitutions.modern) },
                          { name: "1950 to 1989", value: constitutions.postwar, text: formatChartValue(constitutions.postwar) },
                          { name: "Before 1950", value: constitutions.earlier, text: formatChartValue(constitutions.earlier) },
                        ]}
                        color={CHART_CATEGORICAL[3]}
                      />
                    </div>
                  ) : null}
                  <div className="lookup-links">
                    <Link href="/constitution">Constitutions</Link>
                    <Link href="/constitution/search">Search texts</Link>
                  </div>
                </article>

                <article className="lookup-cell">
                  <h3><Link href="/rankings">Rankings and living conditions</Link></h3>
                  <p>Sortable tables of publisher measures and living-conditions indicators on their original scales.</p>
                  {conditionsSample.length > 0 ? (
                    <div className="lookup-visual">
                      <p className="lookup-caption">
                        Example: life expectancy at birth, years{conditionsYear ? ` (${conditionsYear})` : ""}
                        <SourceMark notes={conditionsNotes} />
                      </p>
                      <AmountBars
                        stacked
                        max={100}
                        rows={conditionsSample.map(({ name, value, display, year }) => ({
                          name: conditionsYear || !year ? name : `${name} (${year})`,
                          value,
                          text: display,
                        }))}
                        color={CHART_CATEGORICAL[2]}
                      />
                    </div>
                  ) : null}
                  <div className="lookup-links">
                    <Link href="/rankings">Rankings</Link>
                    <Link href="/civica-conditions">Conditions</Link>
                  </div>
                </article>
              </div>
            </PhoneFold>
          </div>

          <article className="lookup-cell lookup-cell--band">
            <div className="lookup-band__copy">
              <h3><Link href="/governance-evidence">Check the evidence</Link></h3>
              {/* PUBLIC_CLAIM: home.secondary-research */}
              <p>
                The dashboard presents governance observations on their original scales. It does not average them into a Civica country ranking.
              </p>
            </div>
            {example ? (
              <div className="lookup-band__visual">
                <SourceComparison panel={example.panel} size="inline" href="#sources-differ" gapMark={<SourceMark notes={gap} />} />
              </div>
            ) : null}
            <div className="lookup-links">
              <Link href="/governance-evidence">Governance evidence</Link>
              <Link href="/methodology/approach">Methodology</Link>
            </div>
          </article>
        </div>
      </PageSection>

      {/* 3. What is on a country page */}
      <PageSection
        id="inside-a-country"
        title="What is on a country page"
        lead={<p>Every country profile uses the same three tabs and six sections, so you always know where to look.</p>}
      >
        <div className="country-anatomy">
          <div className="country-anatomy__pages">
            <ol className="anatomy-pages">
              <li>
                <b>Factbook</b>
                <span>Who governs today, parliament seats, elections, publisher evidence, where sources differ, and the almanac.</span>
              </li>
              <li>
                <b>Among all states</b>
                <span>Where the country stands across global rankings, living conditions, legislation, organizations, and downloads.</span>
              </li>
              <li>
                <b>Constitution</b>
                <span>The full indexed text with section links, topics, enactment year, and amendment history.</span>
              </li>
            </ol>
            <div className="anatomy-samples">
              <span>Open a country:</span>
              {SAMPLE_COUNTRIES.map(({ slug, name }) => (
                <IntentLink key={slug} href={`/country/${slug}`}>{name}</IntentLink>
              ))}
            </div>
          </div>

          {/* PROVENANCE_COVERAGE: home.country-card */}
          <PhoneFold summary="Six sections on every country page">
            <ul className="anatomy-sections">
              <li>
                <b>Government</b>
                <span>Heads of state and government, cabinet, courts, and constitutional form.</span>
              </li>
              <li>
                <b>Legislature</b>
                <span>Seats by party with the majority line marked.</span>
                {specimenChamber && specimenReading && !specimenReading.problem ? (
                  <div className="anatomy-specimen">
                    <SeatStrip chamber={specimenChamber.reading} />
                    <span className="anatomy-specimen__note">
                      Example: <IntentLink href={`/country/${specimenChamber.country.slug}`}>{specimenChamber.country.name}</IntentLink>,{" "}
                      {specimenReading.name.replace(/^German /, "")} ({formatChartValue(specimenReading.total)} seats).
                      <SourceMark notes={specimenNotes} />
                    </span>
                  </div>
                ) : null}
              </li>
              <li>
                <b>Elections</b>
                <span>Past election results, turnout, voting rules, and when the country votes next.</span>
              </li>
              <li>
                <b>Evidence and history</b>
                <span>Multi-year publisher series kept on their original scales.</span>
              </li>
              <li>
                <b>Where sources differ</b>
                <span>Every publisher’s figure side by side with the rule used to choose one.</span>
              </li>
              <li>
                <b>Almanac and sources</b>
                <span>Geography, people, and economy with citations, import dates, and reuse terms.</span>
              </li>
            </ul>
          </PhoneFold>
        </div>
      </PageSection>

      {/* 4. Where the facts come from: one worked example chosen by a written rule */}
      {example ? (
        <PageSection
          id="sources-differ"
          title="Where the facts come from"
          lead={
            <p>
              Publishers often report different figures for the same country and year. Civica keeps every figure it collects, shows one by a written rule, and puts the rest beside it.
            </p>
          }
        >
          <p className="home-example-label">
            Example: <IntentLink href={`/country/${example.country.slug}`}>{example.country.name}</IntentLink>, population. Chosen by rule from widely known states with a visible same-year difference between publishers.
          </p>
          <SourceComparison
            panel={example.panel}
            size="figure"
            place={example.country.name}
            gapMark={<SourceMark notes={gap} />}
            source={<SourceLine notes={compared} />}
          />
        </PageSection>
      ) : null}

      {/* 5. Elections & World leaders */}
      <div className="home-now">
        <section aria-labelledby="home-elections">
          <h2 id="home-elections">Elections</h2>
          <VoteTable caption="Upcoming national elections" votes={settled.slice(0, FIRST_VOTES)} />
          {settled.length > FIRST_VOTES ? (
            <Disclosure look="line" summary={`${plural(settled.length - FIRST_VOTES, "more election")} through ${votes.until}`}>
              <VoteTable caption={`Later national elections through ${votes.until}`} votes={settled.slice(FIRST_VOTES)} />
            </Disclosure>
          ) : null}
          <div className="home-source">
            <SourceLine notes={voteNotes} />
            <p>{classYear}</p>
            <p>
              The CIA World Factbook stopped in January 2026, so dates moved since then are not in it.{" "}
              <Link href="/elections">Full election calendar</Link>
            </p>
          </div>
        </section>

        <section aria-labelledby="home-leaders">
          <h2 id="home-leaders">World leaders</h2>
          {newInOffice.length > 0 ? (
            <PhoneFold summary={`Latest ${Math.min(FIRST_ARRIVALS, newInOffice.length)} changes in office`}>
              <Arrivals people={newInOffice.slice(0, FIRST_ARRIVALS)} />
              <div className="home-source">
                <SourceLine notes={arrived} />
                <p>{classYear}</p>
              </div>
            </PhoneFold>
          ) : null}
          <div className="home-source">
            <p><Link href="/leaders">All world leaders</Link></p>
          </div>
        </section>
      </div>

      {/* 6. Who makes Civica and how to use it */}
      <AboutBand catalogCount={catalogCount} posts={recordPosts} />

      {/* Sources: one press away on both desktop and mobile, opened automatically by any footnote mark */}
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
          Civica Atlas is a provenance-first comparative reference to how every country is governed. Independent and nonpartisan, it is built on source-native evidence.
          {/* PROVENANCE_COVERAGE: home.catalog-count */}
          {catalogCount ? ` It covers ${catalogCount} countries and territories.` : null}
          {" "}Free to read, with no ads or paywalls.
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
          <p>Essays on government and the data behind it.</p>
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

function VoteTable({ caption, votes }: { caption: string; votes: readonly NextVote<HomeState>[] }) {
  return (
    <DataTable
      caption={caption}
      captionHidden
      narrow="lines"
      rows={votes}
      rowKey={({ id }) => id}
      columns={[
        { id: "when", label: "When", cell: ({ when }) => <span className="nowrap">{when}</span> },
        { id: "country", label: "Country", cell: ({ country }) => <Marked country={country} /> },
        { id: "votes", label: "What is voted on", cell: ({ votes: what }) => what },
        {
          id: "certainty",
          label: "How sure is the date",
          cell: ({ certainty, recordUrl, country }) => (
            <>
              {certainty}
              {recordUrl ? (
                <>
                  {" "}
                  <a href={recordUrl} rel="external noreferrer">
                    Record<span className="sr-only"> of the vote in {country.name}</span>
                  </a>
                </>
              ) : null}
            </>
          ),
        },
      ]}
    />
  );
}
