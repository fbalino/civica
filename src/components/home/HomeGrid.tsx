import type { ReactNode } from "react";
import Link from "next/link";
import { IntentLink } from "@/components/IntentLink";

import { ClassMark } from "@/components/country/ClassMark";
import { RegimeMeanings } from "@/components/country/RegimeMeanings";
import { SeatStrip } from "@/components/charts/inline";
import { readChamber } from "@/components/charts/power/chamber";
import { incomeLayer, regimeLayer, StateTiles } from "@/components/charts/world";
import { Unfold } from "@/components/almanac/Unfold";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { LinkRows } from "@/components/editorial/LinkRows";
import { Notice } from "@/components/editorial/Notice";
import { PhoneFold } from "@/components/editorial/PhoneFold";
import { PageSection } from "@/components/editorial/PageSection";
import { SourceComparison } from "@/components/sources/SourceComparison";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine, SourceNotes } from "@/components/sources/SourceNotes";
import { atlasLayerEdition, regimeYear, regimeYearWords } from "@/lib/atlas/layer-edition";
import { formatChartDate, formatChartValue } from "@/lib/charts/format";
import { joinWords } from "@/lib/charts/words";
import { capital } from "@/lib/text/case";
import { insideSentence } from "@/lib/text/votes";
import { whoControls } from "@/lib/country/chamber-answer";
import { MISSING_CLASSES_NOTE } from "@/lib/country/regime-definitions";
import { NO_REGIME_CLASS, regimeMark } from "@/lib/country/regime-mark";
import { CIA_FACTBOOK_RETRIEVED_AT, sourceLabel } from "@/lib/data/sources";
import { countReferenceJurisdictions } from "@/lib/db/queries-jurisdictions";
import { calendarDate } from "@/lib/elections/date-status";
import { plural } from "@/lib/text/plural";
import { dueInWords, type NextVote } from "@/lib/elections/next-votes";
import { loadHome, type CountryBrief, type HomeData, type HomeState } from "@/lib/home/load";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { CALCULATION_NOTES, createSourceNotes, type PublisherSource } from "@/lib/provenance/source-notes";
import { CountryBriefs, type Brief, type BriefFact } from "./CountryBriefs";
import { GovernmentStarts } from "./GovernmentStarts";

/** Heads of government who arrived in this many years or fewer count as recent. */
const RECENT_YEARS = 4;
/** Votes shown before the rest is folded. */
const FIRST_VOTES = 4;
/** People shown before the rest is folded. */
const FIRST_ARRIVALS = 4;

/** The Factbook is read in one edition, so its two uses on the page are one note. */
const exampleNote = (sourceId: string) => (sourceId === "cia_factbook" ? sourceId : `example-${sourceId}`);

/** Every publisher the page may cite. Each is numbered when it is first cited. */
function publishersOf({ layers, example, leadersReadAt, wikidataElectionsReadAt, termsReadAt, briefs }: HomeData) {
  const compared = Object.fromEntries(
    (example?.panel.rows ?? []).map((row): [string, PublisherSource] => [
      exampleNote(row.sourceId),
      { source: row.sourceId, name: row.publisher, edition: row.edition ? row.edition.charAt(0).toUpperCase() + row.edition.slice(1) : `Figure for ${row.when}`, retrievedAt: example!.panel.canonicalRetrievedAt, url: row.pageUrl ?? undefined },
    ]),
  );
  const chambers = Object.fromEntries(
    briefs.flatMap(({ chamber }): [string, PublisherSource][] =>
      chamber?.source ? [[`seats-${chamber.source.id}`, { source: chamber.source.id, name: `${sourceLabel(chamber.source.id)}, seats by party`, edition: "Current record", retrievedAt: chamber.source.retrievedAt, url: chamber.source.id === "ipu_parline" ? "https://data.ipu.org/" : undefined }]] : [],
    ),
  );
  return {
    ...compared,
    ...chambers,
    vdem: { source: "vdem", name: "V-Dem, Regimes of the World", edition: atlasLayerEdition(layers.regime), retrievedAt: layers.regime.lastSyncedAt, url: layers.regime.sourceUrl ?? undefined },
    income: { source: "world_bank", name: "World Bank, income groups", edition: atlasLayerEdition(layers.income), retrievedAt: layers.income.lastSyncedAt, url: "https://datahelpdesk.worldbank.org/knowledgebase/articles/906519" },
    leaders: { source: "wikidata", name: "Wikidata, officeholders", edition: "Current record", retrievedAt: leadersReadAt, url: "https://www.wikidata.org/" },
    wikidata: { source: "wikidata", name: "Wikidata, elections", edition: "Current record", retrievedAt: wikidataElectionsReadAt, url: "https://www.wikidata.org/" },
    terms: { source: "ipu_parline", name: "IPU Parline, last elections and length of terms", edition: "Current record", retrievedAt: termsReadAt, url: "https://data.ipu.org/" },
    cia_factbook: { source: "cia_factbook", name: "CIA World Factbook", edition: "Archived edition of January 2026", retrievedAt: CIA_FACTBOOK_RETRIEVED_AT, url: "https://github.com/factbook/factbook.json" },
  } satisfies Record<string, PublisherSource>;
}

const CALCULATIONS = {
  classes: "Civica counted the sovereign states in each class.",
  gap: CALCULATION_NOTES.gap,
  recent: "Civica counted the heads of government by the year they took office.",
  due: "Civica added the length of a term to the last election to find the year the next one is due.",
};

/** A country's name with the mark of its class. The name says the country; the mark repeats what the tiles show. */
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
        <Sections data={data} today={today} holds={<AtlasHoldings catalogCount={catalogCount} />} />
      ) : (
        <section className="home-opening" aria-labelledby="home-title">
          <h1 id="home-title" className="page-header__title">How every country is governed</h1>
          <CountrySearchCombobox placeholder="Find a country" ariaLabel="Search countries and areas" />
          {catalogAvailable ? null : (
            <Notice tone="warning">
              The country catalog is temporarily unavailable. Civica is not
              treating this as a zero-country atlas.
            </Notice>
          )}
          <AtlasHoldings catalogCount={null} />
        </section>
      )}
    </div>
  );
}

/** What a reader can go to, and what Civica Atlas is. */
function AtlasHoldings({ catalogCount }: { catalogCount: number | null }) {
  return (
    <PageSection
      id="holds"
      title="What the atlas holds"
      /* PUBLIC_CLAIM: home.visible-positioning */
      lead={
        <p>
          Civica Atlas is a provenance-first comparative reference to how every
          country is governed. Independent and nonpartisan, it is built on
          source-native evidence.
          {/* PROVENANCE_COVERAGE: home.catalog-count */}
          {catalogCount ? ` It covers ${catalogCount} countries and territories.` : null}
        </p>
      }
    >
      {/* The menu and the foot of the page lead to all of these, so a phone keeps them folded. */}
      <Unfold when="phone" closedLabel="Six places to go from here" openLabel="Fold the six places">
        <LinkRows
          rows={[
            { href: "/country", title: "Countries", text: "Institutions, leaders, people, and economy, with their sources." },
            { href: "/atlas", title: "World map", text: "Regimes and income groups, drawn where they are." },
            { href: "/compare", title: "Compare", text: "Two countries, side by side." },
            /* PUBLIC_CLAIM: home.secondary-research */
            { href: "/governance-evidence", title: "Governance evidence", text: "The dashboard presents governance observations on their original scales. It does not average them into a Civica country ranking." },
            { href: "/methodology/approach", title: "Methodology", text: "How Civica chooses between sources, and what it cannot yet say." },
            { href: "/blog", title: "The Record", text: "Essays on government and the data behind it." },
          ]}
        />
      </Unfold>
    </PageSection>
  );
}

function Sections({ data, today, holds }: { data: HomeData; today: string; holds: ReactNode }) {
  const { states, layers, example, briefs, governments, votes } = data;
  const notes = createSourceNotes({ publishers: publishersOf(data) as Record<string, PublisherSource>, calculations: CALCULATIONS });

  // Cited in the order the page is read.
  const opening = {
    regime: notes.cite("vdem"),
    income: notes.cite("income"),
    counted: notes.cite("classes"),
  };
  const compared = example ? notes.cite(...new Set(example.panel.rows.map(({ sourceId }) => exampleNote(sourceId))), "gap") : [];
  const gap = notes.cite("gap");
  const briefly = briefs.map((brief) => ({ brief, office: notes.cite("leaders"), seats: brief.chamber?.source ? notes.cite(`seats-${brief.chamber.source.id}`) : brief.chamber?.factbook ? notes.cite("cia_factbook") : [], vote: notes.cite(...(brief.nextVote?.sources ?? []).flatMap((source) => (source === "ipu_parline" ? (["terms", "due"] as const) : [source]))) }));
  const governing = notes.cite("leaders", "cia_factbook", "recent");
  const voting = notes.cite("wikidata", "cia_factbook", ...(votes.yearOnly.some(({ source }) => source === "ipu_parline") ? (["terms", "due"] as const) : []));
  const arrived = notes.cite("leaders");
  const listed = notes.list();
  const used = [...new Map([opening.regime, ...briefly.flatMap(({ office, seats, vote }) => [office, seats, vote])].flat().map((note) => [note.id, note])).values()];

  const thisYear = Number(today.slice(0, 4));
  const since = thisYear - RECENT_YEARS;
  const started = governments.people.filter(({ start }) => start !== null);
  const recent = started.filter(({ start }) => Number(String(start).slice(0, 4)) >= since).length;
  const publishers = example?.panel.comparison.sources ?? 0;
  const { twoPresidents, contradicted } = governments.leftOut;
  // A date nobody has confirmed for months does not stand among the dated votes.
  const settled = votes.dated.filter(({ unconfirmed }) => !unconfirmed);
  const unconfirmed = votes.dated.filter((vote) => vote.unconfirmed);

  /** Under every list that marks a country with its class. */
  const classYear = `The mark beside a country is V-Dem’s class for ${regimeYearWords(layers.regime)}.`;

  return (
    <>
      {/* PROVENANCE_COVERAGE: home.records */}
      <section className="home-atlas" aria-labelledby="home-title">
        <StateTiles
          arrival="on-load"
          states={states.map(({ iso3, name, slug }) => ({ iso3, name, href: `/country/${slug}` }))}
          layers={[
            regimeLayer({
              values: Object.fromEntries(states.map(({ iso3, regime }) => [iso3, regime])),
              source: <>{atlasLayerEdition(layers.regime)}. Each class is for {regimeYearWords(layers.regime)}.<SourceMark notes={opening.regime} /> Round marks are the classes <span className="nowrap">V-Dem</span> calls democracies, square marks autocracies. Counted by Civica.<SourceMark notes={opening.counted} /> {MISSING_CLASSES_NOTE}<RegimeMeanings /></>,
            }),
            incomeLayer({
              values: Object.fromEntries(states.map(({ iso3, income }) => [iso3, income])),
              source: <>{atlasLayerEdition(layers.income)}.<SourceMark notes={opening.income} /> Counted by Civica.<SourceMark notes={opening.counted} /></>,
            }),
          ]}
        >
          <h1 id="home-title" className="page-header__title">How every country is governed</h1>
          <p className="home-atlas__lede">
            One tile is one sovereign state, whatever its size. The color is the
            class <span className="nowrap">V-Dem</span> gave its regime for{" "}
            {regimeYearWords(layers.regime)}.
            <SourceMark notes={opening.regime} /> World Bank income groups are one
            tap away.
            <SourceMark notes={opening.income} />
          </p>
        </StateTiles>
      </section>

      {example ? (
        <PageSection
          id="sources-differ"
          title={example.panel.comparison.differs ? `Sources disagree about how many people live in ${example.country.name}` : `${formatChartValue(publishers)} publishers count the people of ${example.country.name}`}
          lead={
            <p>
              Civica keeps every figure it collects, shows one by a written rule, and says why. This is how that
              looks for one fact. <IntentLink href={`/country/${example.country.slug}`}>The page on {example.country.name}</IntentLink> has the others.
            </p>
          }
        >
          <SourceComparison panel={example.panel} size="figure" gapMark={<SourceMark notes={gap} />} source={<SourceLine notes={compared} />} />
        </PageSection>
      ) : null}

      {briefs.length > 0 ? (
        <PageSection
          title={new Set(briefs.map(({ country }) => country.regime)).size === briefs.length && briefs.length === 4 ? "Four classes, four countries" : "How a few countries are governed"}
          lead={<p>One country from each class: who holds the top offices, who is largest in the legislature, and what comes to a vote next. The class is for {regimeYearWords(layers.regime)}, so it can be older than the government beside it.</p>}
        >
          {/* PROVENANCE_COVERAGE: home.country-card */}
          <CountryBriefs briefs={briefly.map(({ brief, office, seats, vote }) => briefWords(brief, { office: <SourceMark notes={office} />, seats: <SourceMark notes={seats} />, vote: <SourceMark notes={vote} /> }, regimeYear(layers.regime)))} />
          <div className="home-source">
            <SourceLine notes={used} />
            <p>The colored part of a bar is the largest party. The line marks a majority.</p>
          </div>
        </PageSection>
      ) : null}

      {started.length > 0 ? (
        <GovernmentStarts
          id="governments"
          lead
          headingLevel={2}
          title={`${recent} of ${started.length} heads of government took office in ${since} or later`}
          description={<>Each dot is one person Wikidata records in office on {formatChartDate(data.leadersReadAt)}, over the year they arrived. Where the record has a council, or no first day, the person or the day is the CIA World Factbook’s.</>}
          source={<SourceLine notes={governing} />}
          notes={
            twoPresidents.length + contradicted.length > 0 ? (
              <Disclosure look="line" summary={`${twoPresidents.length + contradicted.length} countries are left out, because the records disagree`}>
                {contradicted.length > 0 ? <p>The CIA names somebody else, in its World Factbook or in a later list of world leaders, in {joinWords(contradicted)}. Each country’s page shows both names.</p> : null}
                {twoPresidents.length > 0 ? <p>Wikidata names two presidents at once in {joinWords(twoPresidents)}.</p> : null}
              </Disclosure>
            ) : undefined
          }
          people={governments.people}
          asOf={data.leadersReadAt}
          named={4}
          since={since}
        />
      ) : null}

      <div className="home-now">
        <section aria-labelledby="home-votes">
          <h2 id="home-votes">Next votes</h2>
          <VoteTable caption="The next national votes" votes={settled.slice(0, FIRST_VOTES)} />
          {settled.length > FIRST_VOTES ? (
            <Disclosure look="line" summary={`${settled.length - FIRST_VOTES} more votes by the end of ${votes.until}`}>
              <VoteTable caption={`Later national votes, to the end of ${votes.until}`} votes={settled.slice(FIRST_VOTES)} />
            </Disclosure>
          ) : null}
          {unconfirmed.length > 0 ? (
            <p className="home-now__also">
              Expected this month, as of {formatChartDate(CIA_FACTBOOK_RETRIEVED_AT.slice(0, 7))}, and not confirmed since: {joinWords(unconfirmed.map(({ country, votes: what }) => `${insideSentence(what)} in ${country.name}`))}.
            </p>
          ) : null}
          {votes.yearOnly.length > 0 ? (
            <Disclosure look="line" summary={`${plural(votes.yearOnly.length, "more vote")} due in ${votes.until}, with no month on record`}>
              <p className="home-now__also">{capital(dueInWords(votes.yearOnly))}.</p>
            </Disclosure>
          ) : null}
          <div className="home-source">
            <SourceLine notes={voting} />
            <p>{classYear}</p>
            <p>The Factbook stopped in January 2026, so a date moved since then is not in it. <Link href="/elections">All elections</Link></p>
          </div>
        </section>
        <section aria-labelledby="home-arrivals">
          <h2 id="home-arrivals">New in office</h2>
          {data.newInOffice.length > 0 ? (
            <PhoneFold summary={`The ${data.newInOffice.length} latest arrivals`}>
              <Arrivals people={data.newInOffice.slice(0, FIRST_ARRIVALS)} />
              {data.newInOffice.length > FIRST_ARRIVALS ? (
                <Disclosure look="line" summary={`${data.newInOffice.length - FIRST_ARRIVALS} more`}>
                  <Arrivals people={data.newInOffice.slice(FIRST_ARRIVALS)} />
                </Disclosure>
              ) : null}
              <div className="home-source">
                <SourceLine notes={arrived} />
                <p>{classYear}</p>
              </div>
            </PhoneFold>
          ) : null}
          <div className="home-source"><p><Link href="/leaders">All world leaders</Link></p></div>
        </section>
      </div>

      {holds}

      <PageSection id="sources" title="Sources">
        <SourceNotes notes={listed} fold />
      </PageSection>
    </>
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
              {recordUrl ? <> <a href={recordUrl} rel="external noreferrer">Record<span className="sr-only"> of the vote in {country.name}</span></a></> : null}
            </>
          ),
        },
      ]}
    />
  );
}

/** One country's answers in words, with what is missing said in the same place. */
function briefWords({ country, offices, chamber, nextVote }: CountryBrief, marks: Record<"office" | "seats" | "vote", ReactNode>, classYear: number | null): Brief {
  const facts: BriefFact[] = offices.map(({ role, name, title, since }) => ({
    label: role,
    value: name,
    detail: <>{title}{since === null ? ", start date not on record" : <>, since <span className="nowrap">{formatChartDate(since)}</span></>}{marks.office}</>,
    wide: offices.length === 1,
  }));
  if (offices.length === 0) facts.push({ label: "Head of state and government", value: null, detail: "Not on record", wide: true });

  if (chamber) {
    const { factbook, reading, source } = chamber;
    const { blocs, held, problem, total } = readChamber(reading);
    const { answer, remarks } = whoControls([reading]);
    const name = reading.name.replace(/^German /, "");
    facts.push(
      problem || held === null
        ? // Nobody signs these seats, so their number is the Factbook's.
          { label: reading.name, value: `${formatChartValue(source ? total : (factbook?.total ?? total))} seats`, detail: <>{!source && factbook?.how ? `${factbook.how}. ` : null}{problem ?? "The record names no party."}{marks.seats}</> }
        : {
            label: reading.won ? `The last vote for the ${name}` : `Largest in the ${name}`,
            value: blocs[0].name,
            detail: <>{reading.won ? `${answer!.headline}. ${answer!.detail}` : [`${formatChartValue(held)} of ${formatChartValue(total)} seats`, remarks].filter(Boolean).join(". ")}{marks.seats}</>,
            figure: <SeatStrip chamber={reading} />,
          },
    );
  } else {
    facts.push({ label: "Legislature", value: null, detail: "No chamber on record" });
  }

  facts.push(
    nextVote
      ? { label: "Next election", value: nextVote.when, detail: <>{nextVote.votes}. {nextVote.certainty}{marks.vote}</> }
      : { label: "Next election", value: null, detail: "No date on record" },
  );
  return { slug: country.slug, name: country.name, classed: regimeMark(country.regime), classYear, facts };
}
