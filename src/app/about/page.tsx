import type { Metadata } from "next";
import Link from "next/link";
import { SourceDot } from "@/components/SourceDot";
import { DataTable } from "@/components/editorial/DataTable";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { Disclosure } from "@/components/editorial/Disclosure";
import { LinkRows } from "@/components/editorial/LinkRows";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import type { ReaderSidebarItem } from "@/components/editorial/ReaderSidebar";
import type { FoldOptions } from "@/lib/content/markdown/rehype-folds";
import { MarkdownContent } from "@/components/content/MarkdownContent";
import { PROVENANCE_COVERAGE_SUMMARY } from "@/lib/claims/provenance-coverage";
import { prettyDisplayValue } from "@/lib/data/humanize-label";
import { getAllSources } from "@/lib/db/queries-sources";
import { civicaIndex, pulse } from "@/lib/content/site-state";
import { withOg } from "@/lib/og";
import {
  PROJECT_DISCLOSURE,
  PROJECT_DISCLOSURE_ARTIFACT_PATH,
  PROJECT_DISCLOSURE_PUBLIC_SECTIONS,
} from "@/lib/research/project-disclosure";
import { formatPublicDate, withWrittenDates } from "@/lib/i18n/presentation";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "About — A Provenance-First Reference Atlas",
  // PUBLIC_CLAIM: about.metadata-positioning
  description:
    "Civica Atlas is a provenance-first comparative reference to how every country is governed. The atlas is primary; the Civica Index and Pulse are secondary research experiments.",
  alternates: { canonical: "https://civicaatlas.org/about" },
  openGraph: withOg({
    title: "About Civica Atlas — A Provenance-First Reference Atlas",
    description:
      "A provenance-first comparative reference to how every country is governed, with explicitly experimental Index and Pulse research outputs.",
    url: "https://civicaatlas.org/about",
  }),
};

const SOURCE_DESCRIPTIONS: Record<string, string> = {
  cia_factbook:
    "Comprehensive country profiles covering geography, demographics, government, economy, military, and more. The Factbook was sunset on February 4, 2026; Civica preserves the final January 2026 archive as a frozen reference layer.",
  wikidata:
    "Structured knowledge base providing the country-identity spine plus heads of state, heads of government, and legislative body data. Updated regularly via SPARQL queries.",
  ipu_parline:
    "Inter-Parliamentary Union database on national parliaments. Provides chamber composition, electoral systems, and parliamentary structure for legislatures worldwide.",
  constitute_project:
    "Full-text constitution database. Civica draws on a growing set of constitutional texts, amendment histories, and comparative constitutional data for selected jurisdictions.",
  parlgov:
    "Political party and election data for established democracies. Covers party positions, election results, and cabinet composition across parliamentary systems.",
  congress_gov:
    "Official legislative information for the United States Congress. Bill texts, voting records, and member data via the Library of Congress API.",
  uk_parliament:
    "Members API for the Parliament of the United Kingdom. Current and historical data on MPs, Lords, constituencies, and parliamentary activity.",
  eu_parliament:
    "Open data portal for the European Parliament. MEP profiles, committee membership, plenary votes, and legislative procedure data.",
  bjornskov_rode:
    "Academic regime-classification dataset (Bjørnskov & Rode 2020, distributed by QoG). Underpins Civica's regime-type taxonomy as an alternate governance lens.",
  vdem:
    "Varieties of Democracy — indicators on democratic quality produced by the V-Dem Institute. Provides Regimes of the World classification used as Civica's default governance peer lens.",
  worldbank_wgi:
    "Worldwide Governance Indicators — World Bank's six aggregate measures of governance quality, an input to the Civica Index.",
  worldbank_wdi:
    "World Development Indicators — World Bank's flagship economic and demographic dataset.",
  freedom_house:
    "Freedom in the World — annual assessment of political rights and civil liberties.",
  transparency_intl:
    "Corruption Perceptions Index — Transparency International's ranking of perceived public-sector corruption.",
  undp_hdi:
    "Human Development Index — UNDP composite measure of health, education, and standard of living.",
  global_peace_index:
    "Global Peace Index — Institute for Economics & Peace measure of societal safety, ongoing conflict, and militarisation.",
  fragile_states_index:
    "Fragile States Index — Fund for Peace annual assessment of state vulnerability.",
  imf_weo:
    "World Economic Outlook — IMF macroeconomic measurements and projections covering inflation, GDP, fiscal balance, and external accounts.",
  un_data:
    "UN Data and World Population Prospects — demographic and development data from UN Statistics Division and UN DESA.",
  who_gho:
    "Global Health Observatory — WHO health indicators including life expectancy, infant mortality, and disease burden.",
  unesco_uis:
    "UNESCO Institute for Statistics — education and literacy indicators including attainment levels and enrolment rates.",
  oecd_stat:
    "OECD.Stat — economic, social, and governance indicators for OECD members and selected partner countries.",
  fao_faostat:
    "FAOSTAT — agricultural, land-use, and food-security statistics from the UN Food and Agriculture Organization.",
  ilo_ilostat:
    "ILOSTAT — labour-market statistics from the International Labour Organization, including ILO-modelled estimates for low-survey-coverage countries.",
  eurostat:
    "Eurostat — official statistics for EU member states and EFTA countries, harmonized methodology across the European Statistical System.",
  wto_stats:
    "WTO Stats — international trade statistics from the World Trade Organization, focused on merchandise trade flows and tariff data.",
  cia_world_leaders:
    "CIA World Leaders — directory of heads of state, heads of government, and national cabinets maintained by the US Central Intelligence Agency.",
  international_idea:
    "International IDEA — voter turnout and electoral participation records.",
  vparty:
    "V-Dem V-Party — expert-coded ideological and organizational data on political parties (fixed 2022 academic release).",
  us_census:
    "US Census Bureau — official demographic and economic statistics for the United States.",
  ons_uk:
    "Office for National Statistics (UK) — official population, CPIH inflation, GDP growth, unemployment, and public-sector net debt for the United Kingdom.",
  insee_fr:
    "INSEE — official population, inflation, GDP, and unemployment statistics for France.",
  statcan_ca:
    "Statistics Canada — official population, inflation, GDP, and unemployment statistics for Canada.",
  ibge_br:
    "IBGE — official population, IPCA inflation, unemployment, and GDP statistics for Brazil.",
  stats_sa:
    "Statistics South Africa — official population, CPI inflation, labour-force unemployment, and quarterly GDP releases for South Africa.",
  legisinfo_ca:
    "LEGISinfo — official bill records from the Parliament of Canada.",
  camara_br:
    "Câmara dos Deputados — official legislative bill records from Brazil's lower chamber.",
  senado_br:
    "Senado Federal — official legislative records from Brazil's Senate.",
  bundestag_dip:
    "Bundestag DIP — official legislative documentation from the German Bundestag.",
  data_assemblee_fr:
    "Assemblée Nationale — open legislative records from France's lower chamber.",
  senat_fr:
    "Sénat — open legislative records from France's Senate.",
  amnesty:
    "Amnesty International — human-rights alerts ingested as a specialist Pulse feed.",
  hrw:
    "Human Rights Watch — human-rights dispatches ingested as a specialist Pulse feed.",
  civicus_monitor:
    "CIVICUS Monitor — civic-space alerts ingested as a specialist Pulse feed.",
  gdelt:
    "GDELT Project — global news-event index ingested as a news Pulse feed.",
  wikimedia_commons:
    "Wikimedia Commons — openly licensed photographs of parliament buildings shown on country pages.",
};

const SECTIONS: ReaderSidebarItem[] = [
  { id: "what-it-is", label: "What it is" },
  { id: "how-it-works", label: "How it works" },
  { id: "methodology", label: "Methodology" },
  { id: "sources", label: "Data sources" },
  { id: "provenance", label: "Provenance" },
  { id: "standing-posture", label: "Standing posture" },
  { id: "language", label: "Language scope" },
  { id: "open-and-free", label: "Access and reuse" },
  { id: "ai-use", label: "Models and agents" },
  { id: "project-disclosure", label: "Funding and independence" },
];

export default async function AboutPage() {
  let dbSources: Awaited<ReturnType<typeof getAllSources>> = [];
  try {
    dbSources = await getAllSources();
  } catch (error) {
    // A failed read aborts the cached render (PLT-033). Without a configured
    // database the source roster and its count are omitted, not shown as zero.
    rethrowDatabaseFailure(error);
  }
  const sourcesForDisplay = dbSources.map((source) => ({
    id: source.id,
    name: source.name,
    license: prettyDisplayValue(source.license),
    retrievedAt: source.lastSyncAt ? source.lastSyncAt.toISOString() : null,
    description: SOURCE_DESCRIPTIONS[source.id] ?? null,
  }));

  // The prose lives in content/about.md; what is live data or a list of links stays here.
  const state = { civicaIndex, pulse };

  const prose = (slice: { from?: string; to?: string }, fold?: FoldOptions) => (
    <section className="editorial-section">
      <MarkdownContent
        file="content/about.md"
        state={state as unknown as Record<string, unknown>}
        stats={null}
        slice={slice}
        fold={fold}
      />
    </section>
  );

  return (
    <MethodologyLayout
      header={{
        title: "About Civica Atlas",
        description: "A provenance-first comparative reference to how every country is governed.",
        plate: {
          src: "/hero-art/pages/home-governance-evidence.webp",
          darkSrc: "/hero-art/pages/home-governance-evidence-dark.webp",
          caption: "A reading room with an armillary sphere and open atlases",
        },
      }}
      items={SECTIONS}
    >
      <section id="what-it-is" className="editorial-section">
        <h2>What it is</h2>
        {/* Everything before "How it works" in content/about.md. */}
        <MarkdownContent
          file="content/about.md"
          state={state as unknown as Record<string, unknown>}
          stats={null}
          slice={{ to: "how-it-works" }}
        />
        <LinkRows
          label="What Civica publishes"
          rows={[
            {
              href: "/country",
              title: "Country profiles",
              text: "Geography, demographics, government, economy, energy, environment, military, and more. Each fact is reconciled across multiple named sources where coverage exists, with source, freshness, and license context attached where available.",
            },
            {
              href: "/governance-evidence",
              title: "Governance evidence",
              text: "A source-native dashboard for comparing established governance indicators without averaging them into a Civica country score or rank. The former composite is preserved as versioned research.",
            },
            {
              href: "/civica-conditions",
              title: "Civica Conditions",
              text: "Material outcomes, kept on a layer of their own.",
            },
            {
              href: "/civica-index/pulse-changelog",
              title: "Civica Pulse",
              text: "An experimental governance-event ledger with model-assisted classification. The public feed reflects the most recent completed run and does not establish a continuous measure of governance change. Numeric effects remain experimental pending representative validation and independent review.",
              meta: pulse.status === "beta" ? "Beta" : undefined,
            },
          ]}
        />
      </section>

      {prose({ from: "how-it-works", to: "standing-posture" })}

      <section id="sources" className="editorial-section">
        <h2>Data sources</h2>
        <p>
          {sourcesForDisplay.length > 0
            ? `Civica currently catalogues ${sourcesForDisplay.length} source records. `
            : "Civica catalogues named source records as the database is available. "}
          Reader surfaces show source and freshness context where the underlying
          record carries it.
        </p>
        {sourcesForDisplay.length > 0 ? (
          <Disclosure summary="Every source and its terms" meta={sourcesForDisplay.length}>
            <DataTable
              caption="Source records"
              captionHidden
              narrow="stack"
              rows={sourcesForDisplay}
              rowKey={({ id }) => id}
              columns={[
                {
                  id: "source",
                  label: "Source",
                  cell: ({ id, name, description, retrievedAt }) => (
                    <>
                      {name} <SourceDot source={id} retrievedAt={retrievedAt} />
                      {description ? <span className="data-table__meta">{description}</span> : null}
                    </>
                  ),
                },
                { id: "terms", label: "Terms", cell: ({ license }) => license },
              ]}
            />
          </Disclosure>
        ) : null}
      </section>

      <section id="provenance" className="editorial-section">
        <h2>Provenance</h2>
        {/* PUBLIC_CLAIM: methodology.provenance-coverage */}
        <p>
          Source indicators appear on supported resolver-backed facts and data
          tables; compact summaries do not all expose the same detail. The
          current audit finds {PROVENANCE_COVERAGE_SUMMARY.complete} of{" "}
          {PROVENANCE_COVERAGE_SUMMARY.total} compact renderer classes (
          {PROVENANCE_COVERAGE_SUMMARY.percent}%) provide source, date or
          vintage, and rights context on the surface itself. See the{" "}
          <Link href="/methodology/approach#reader-pages">
            measured coverage and named exceptions
          </Link>
          .
        </p>
        <DefinitionRows
          rows={[
            { term: <SourceMarkKey state="live" />, key: "live", value: "Filled square: a source that is still updated" },
            {
              term: <SourceMarkKey state="frozen" />,
              key: "frozen",
              value: "Open square: a fixed edition, such as the CIA World Factbook archive of January 2026",
            },
            {
              term: "A figure you can press",
              value:
                "A figure Civica chose between publishers opens a card of its own. Point at it, tap it, or press Enter to see why it was chosen, what the other publishers give and for which year, the editions and their terms, and whether the figure is under review.",
            },
            { term: "Two dots after a figure", value: "Two publishers differ for the same year." },
          ]}
        />
      </section>

      {prose({ from: "standing-posture" }, { keep: 1, words: 60, open: ["standing-posture"] })}

      <section id="project-disclosure" className="editorial-section">
        <h2>Project funding and independence</h2>
        <DefinitionRows
          rows={PROJECT_DISCLOSURE_PUBLIC_SECTIONS.map((section) => ({
            key: section.id,
            term: <span id={`project-disclosure-${section.id}`}>{section.heading}</span>,
            value: withWrittenDates(section.text),
          }))}
        />
        <p>
          Effective {formatPublicDate(PROJECT_DISCLOSURE.effectiveOn, "long")}. The next scheduled review
          is {formatPublicDate(PROJECT_DISCLOSURE.nextScheduledReviewOn, "long")}; the record is also
          reviewed after any material change. The{" "}
          <Link
            href={`https://github.com/fbalino/civica/blob/main/${PROJECT_DISCLOSURE_ARTIFACT_PATH}`}
          >
            machine-readable disclosure
          </Link>{" "}
          is versioned and preserved in its linked reviewer packets. The
          current record is bound to the Index packet and is mandatory when the
          Pulse reviewer packet is assembled. Please{" "}
          <Link href={PROJECT_DISCLOSURE.correctionUrl}>report a correction</Link>{" "}
          if this disclosure is incomplete or outdated.
        </p>
      </section>

      <footer className="editorial-footer-nav">
        <Link href="/about/advisory-board">Advisory board</Link>
        <Link href="/civica-index/methodology">Civica Index methodology</Link>
        <Link href="/methodology">Methodology overview</Link>
      </footer>
    </MethodologyLayout>
  );
}

/** The square SourceDot draws, without a source behind it. */
const SourceMarkKey = ({ state }: { state: "live" | "frozen" }) => (
  <span className={`source-dot source-dot--${state}`} aria-hidden="true" />
);
