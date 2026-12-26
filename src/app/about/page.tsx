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
    "Country profiles covering geography, population, government, economy, military and more. The Factbook closed on February 4, 2026; Civica keeps the final January 2026 edition, which is not updated.",
  wikidata:
    "Country identities, heads of state and government, and legislatures, updated regularly.",
  ipu_parline:
    "The Inter-Parliamentary Union’s database of national parliaments: chambers, electoral systems and parliamentary structure.",
  constitute_project:
    "Full texts of constitutions, with their amendment histories, for a growing set of jurisdictions.",
  parlgov:
    "Parties, elections and cabinets in established parliamentary democracies.",
  congress_gov:
    "Bill texts, votes and members of the United States Congress, through the Library of Congress interface.",
  uk_parliament:
    "Members, constituencies and activity of the United Kingdom Parliament.",
  eu_parliament:
    "Members, committees, plenary votes and legislative procedures of the European Parliament.",
  bjornskov_rode:
    "An academic classification of political regimes (Bjørnskov and Rode 2020, distributed by the Quality of Government Institute), offered as an alternative way to group countries.",
  vdem:
    "Indicators of democratic quality from the V-Dem Institute, including the Regimes of the World classification that Civica uses by default to group peers.",
  worldbank_wgi:
    "Six aggregate measures of the quality of governance, also used in the archived Civica Index.",
  worldbank_wdi:
    "The World Bank’s main economic and demographic dataset.",
  freedom_house:
    "Freedom in the World, an annual assessment of political rights and civil liberties.",
  transparency_intl:
    "The Corruption Perceptions Index, which ranks perceived corruption in the public sector.",
  undp_hdi:
    "The Human Development Index, a composite of health, education and standard of living.",
  global_peace_index:
    "The Institute for Economics & Peace’s measure of safety, conflict and militarisation.",
  imf_weo:
    "The World Economic Outlook: measurements and forecasts of inflation, GDP, fiscal balance and external accounts.",
  un_data:
    "Population and development data from the UN Statistics Division and the Department of Economic and Social Affairs, including World Population Prospects.",
  who_gho:
    "Health indicators such as life expectancy, infant mortality and the burden of disease.",
  unesco_uis:
    "Education and literacy, including attainment and enrolment.",
  oecd_stat:
    "Economic, social and governance indicators for OECD members and selected partners.",
  fao_faostat:
    "Agriculture, land use and food security.",
  ilo_ilostat:
    "Labour statistics, including the ILO’s modelled estimates for countries with few surveys.",
  eurostat:
    "Harmonized official statistics for the EU and EFTA countries.",
  wto_stats:
    "Merchandise trade and tariffs.",
  cia_world_leaders:
    "Heads of state and government and cabinet members, as listed by the US Central Intelligence Agency.",
  international_idea:
    "Voter turnout and electoral participation.",
  vparty:
    "Expert-coded data on parties’ ideology and organization, a fixed academic release of 2022.",
  us_census:
    "Official population and economic statistics of the United States.",
  ons_uk:
    "The UK’s population, inflation (CPIH), GDP growth, unemployment and public-sector net debt.",
  insee_fr:
    "France’s population, inflation, GDP and unemployment.",
  statcan_ca:
    "Canada’s population, inflation, GDP and unemployment.",
  ibge_br:
    "Brazil’s population, inflation (IPCA), unemployment and GDP.",
  stats_sa:
    "South Africa’s population, consumer inflation, unemployment and quarterly GDP.",
  legisinfo_ca:
    "Bills before the Parliament of Canada.",
  camara_br:
    "Bills before Brazil’s Chamber of Deputies.",
  senado_br:
    "Legislative records of Brazil’s Senate.",
  bundestag_dip:
    "Legislative documents of the German Bundestag.",
  data_assemblee_fr:
    "Legislative records of France’s National Assembly.",
  senat_fr:
    "Legislative records of France’s Senate.",
  amnesty:
    "Human-rights alerts that feed Civica Pulse.",
  hrw:
    "Human-rights reports that feed Civica Pulse.",
  civicus_monitor:
    "Alerts about civic space that feed Civica Pulse.",
  gdelt:
    "A global index of news events that feeds Civica Pulse.",
  wikimedia_commons:
    "Openly licensed photographs of parliament buildings shown on country pages.",
};

const SECTIONS: ReaderSidebarItem[] = [
  { id: "what-it-is", label: "What this is" },
  { id: "standing-posture", label: "Who makes it" },
  { id: "project-disclosure", label: "Funding and independence" },
  { id: "sources", label: "Data sources" },
  { id: "provenance", label: "Source marks" },
  { id: "how-it-works", label: "How a figure is chosen" },
  { id: "methodology", label: "What is experimental" },
  { id: "ai-use", label: "How AI is used" },
  { id: "open-and-free", label: "Use and citation" },
  { id: "report", label: "Report a mistake" },
  { id: "language", label: "Language" },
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

  const disclosureRows = PROJECT_DISCLOSURE_PUBLIC_SECTIONS.map((section) => ({
    key: section.id,
    term: <span id={`project-disclosure-${section.id}`}>{section.heading}</span>,
    value: withWrittenDates(section.text),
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
        description: "Who makes this site, where its facts come from, and how to use them.",
        plate: {
          src: "/hero-art/pages/home-governance-evidence.webp",
          darkSrc: "/hero-art/pages/home-governance-evidence-dark.webp",
          caption: "A reading room with an armillary sphere and open atlases",
        },
      }}
      items={SECTIONS}
    >
      <section id="what-it-is" className="editorial-section">
        <h2>What this is</h2>
        {/* Everything before "Who makes it" in content/about.md. */}
        <MarkdownContent
          file="content/about.md"
          state={state as unknown as Record<string, unknown>}
          stats={null}
          slice={{ to: "standing-posture" }}
        />
        <LinkRows
          label="What Civica publishes"
          rows={[
            {
              href: "/country",
              title: "Country profiles",
              text: "Geography, population, government, economy, energy, environment, military and more. Where several publishers cover a fact they are compared, and its source, date and license are given where the record holds them.",
            },
            {
              href: "/governance-evidence",
              title: "Governance evidence",
              text: "Established governance indicators side by side, each on its publisher’s own scale. Civica does not average them into a country score or rank; its earlier composite index is preserved as versioned research.",
            },
            {
              href: "/civica-conditions",
              title: "Civica Conditions",
              text: "Indicators of human development, peace and security, and economic stability, kept separate from one another and from measures of government.",
            },
            {
              href: "/civica-index/pulse-changelog",
              title: "Civica Pulse",
              text: "A log of governance events, classified with the help of AI models.",
              meta: pulse.status === "beta" ? "Beta" : undefined,
            },
          ]}
        />
      </section>

      {prose({ from: "standing-posture", to: "how-it-works" })}

      <section id="project-disclosure" className="editorial-section">
        <h2>Project funding and independence</h2>
        <DefinitionRows rows={disclosureRows.slice(0, 3)} />
        <Disclosure summary="Editorial control, source and vendor relationships, and conflicts of interest">
          <DefinitionRows rows={disclosureRows.slice(3)} />
        </Disclosure>
        <p>
          Effective {formatPublicDate(PROJECT_DISCLOSURE.effectiveOn, "long")}. The next scheduled review
          is {formatPublicDate(PROJECT_DISCLOSURE.nextScheduledReviewOn, "long")}, and the record is also
          reviewed after any material change. The{" "}
          <Link
            href={`https://github.com/fbalino/civica/blob/main/${PROJECT_DISCLOSURE_ARTIFACT_PATH}`}
          >
            machine-readable disclosure
          </Link>{" "}
          is versioned and kept with the packets prepared for reviewers: it is
          attached to the Index packet, and must be attached to the Pulse packet
          when that is assembled. Please{" "}
          <Link href={PROJECT_DISCLOSURE.correctionUrl}>report a correction</Link>{" "}
          if this disclosure is incomplete or outdated.
        </p>
      </section>

      <section id="sources" className="editorial-section">
        <h2>Where the facts come from</h2>
        <p>
          The facts come from published records: international organizations such
          as the World Bank, the IMF and the UN agencies, national statistics
          offices, research projects such as V-Dem, parliaments, Wikidata, and a
          fixed archive of the CIA World Factbook. The Factbook closed on
          February 4, 2026, and Civica keeps its final January 2026 edition.
        </p>
        <p>
          {sourcesForDisplay.length > 0
            ? `The catalogue holds ${sourcesForDisplay.length} source records. Some supply things other than country figures, such as bills or news reports, and not all currently appear on the site. `
            : "Civica keeps a catalogue of its sources, which is listed here when the database is available. "}
          Pages show a source and its date where the underlying record carries
          them.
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
        <h2>Source marks</h2>
        {/* PUBLIC_CLAIM: methodology.provenance-coverage */}
        <p>
          Figures that Civica has compared across publishers, and data tables,
          carry a source mark. Small summaries do not all show the same detail.
          Of {PROVENANCE_COVERAGE_SUMMARY.total} kinds of small summary we
          check, {PROVENANCE_COVERAGE_SUMMARY.complete} (
          {PROVENANCE_COVERAGE_SUMMARY.percent}%) show the source, date and
          reuse terms in place, and the{" "}
          <Link href="/methodology/approach#reader-pages">approach page names the rest</Link>.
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
                "A figure that Civica chose between publishers opens a card of its own. Point at it, tap it or press Enter to see why it was chosen, what the other publishers report and for which year, their editions and terms, and whether the figure is under review.",
            },
            { term: "Two dots after a figure", value: "Two publishers differ for the same year." },
          ]}
        />
      </section>

      {prose(
        { from: "how-it-works" },
        { keep: 1, words: 60, open: ["how-it-works", "methodology", "open-and-free", "report"] },
      )}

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
