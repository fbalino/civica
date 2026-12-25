import type { Metadata } from "next";
import Link from "next/link";
import { SourceDot } from "@/components/SourceDot";
import { PageHeader } from "@/components/PageHeader";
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
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";

// Cached for a day; the daily operations.refresh-pages job re-renders it
// after the day's imports (PLT-033).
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
    "Comprehensive country profiles covering geography, demographics, government, economy, military, and more. The Factbook was sunset on 4 February 2026; Civica preserves the final January 2026 archive as a frozen reference layer.",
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
};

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
    description:
      SOURCE_DESCRIPTIONS[source.id] ??
      "Data source integrated into the Civica pipeline.",
  }));

  // The pure-prose intro + "How it works" + "Methodology" + "Standing
  // posture" + "Access and reuse" sections live in content/about.md.
  // The 3-card "What we do" grid, the DB-driven sources grid, and
  // the provenance-dot legend stay in TSX because they're either
  // bespoke layout or live data, not prose. Per
  // ~/civica/plan/content-templating-audit-v1.md §3.1.
  const state = { civicaIndex, pulse };

  return (
    <>
      <PageHeader
        titleId="about-hero-title"
        display
        title="About Civica Atlas"
        description={
          <>
            A provenance-first comparative reference to how every country is
            governed.
          </>
        }
        plate={{
          src: "/hero-art/pages/home-governance-evidence.webp",
          darkSrc: "/hero-art/pages/home-governance-evidence-dark.webp",
          caption: "A reading room with an armillary sphere and open atlases",
        }}
      />

      <div
        className="editorial-page"
        style={{
          paddingTop: "var(--s-16)",
          paddingBottom: "var(--s-16)",
        }}
      >
        {/* Intro paragraphs — markdown body, sliced to everything
            BEFORE the "How it works" section. */}
      <section className="editorial-section about-prose-intro">
        <MarkdownContent
          file="content/about.md"
          state={state as unknown as Record<string, unknown>}
          stats={null}
          slice={{ to: "how-it-works" }}
        />
      </section>

      <div
        style={{
          height: 1,
          background: "var(--rule-hair)",
          margin: "var(--s-16) 0",
        }}
      />

      <section>
        <h2 className="page-heading" style={{ marginBottom: "var(--s-2)" }}>
          What we do
        </h2>
        <p
          style={{
            fontSize: "var(--text-16)",
            color: "var(--ink-2)",
            lineHeight: "var(--lead-text)",
            marginBottom: "var(--s-6)",
            maxWidth: 720,
          }}
        >
          The country atlas is Civica&rsquo;s primary publication. The Index and
          Pulse are secondary research experiments, shown here with their beta
          status and limitations.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 1,
            background: "var(--surface-raised)",
            overflow: "hidden",
            marginBottom: "var(--s-6)",
          }}
        >
          <div
            style={{
              background: "var(--surface-page)",
              padding: "var(--s-5) var(--s-6)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--s-2)",
            }}
          >
            <h3
              style={{
                fontSize: "var(--text-18)",
                fontWeight: "var(--weight-head)",
                margin: 0,
                color: "var(--ink-1)",
              }}
            >
              <Link
                href="/country"
                style={{ color: "inherit", textDecoration: "none" }}
              >
                Country Profiles
              </Link>
            </h3>
            <p
              style={{
                fontSize: "var(--text-16)",
                color: "var(--ink-2)",
                lineHeight: "var(--lead-text)",
                margin: 0,
              }}
            >
              Country dossiers — geography, demographics, government, economy,
              energy, environment, military, and more. Each fact is reconciled
              across multiple named sources where coverage exists, with source,
              freshness, and license context attached where available.
            </p>
          </div>

          <div
            style={{
              background: "var(--surface-page)",
              padding: "var(--s-5) var(--s-6)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--s-2)",
            }}
          >
            <h3
              style={{
                fontSize: "var(--text-18)",
                fontWeight: "var(--weight-head)",
                margin: 0,
                color: "var(--ink-1)",
              }}
            >
              <Link
                href="/governance-evidence"
                style={{ color: "inherit", textDecoration: "none" }}
              >
                Governance Evidence
              </Link>
            </h3>
            <p
              style={{
                fontSize: "var(--text-16)",
                color: "var(--ink-2)",
                lineHeight: "var(--lead-text)",
                margin: 0,
              }}
            >
              A source-native dashboard for comparing established governance
              indicators without averaging them into a Civica country score or
              rank. The former composite is preserved as versioned research;
              material outcomes remain on the separate{" "}
              <Link href="/civica-conditions">Civica Conditions</Link> layer.
            </p>
          </div>

          <div
            style={{
              background: "var(--surface-page)",
              padding: "var(--s-5) var(--s-6)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--s-2)",
            }}
          >
            <h3
              style={{
                fontSize: "var(--text-18)",
                fontWeight: "var(--weight-head)",
                margin: 0,
                color: "var(--ink-1)",
              }}
            >
              <Link
                href="/civica-index/pulse-changelog"
                style={{ color: "inherit", textDecoration: "none" }}
              >
                Civica Pulse
              </Link>
            </h3>
            <p
              style={{
                fontSize: "var(--text-16)",
                color: "var(--ink-2)",
                lineHeight: "var(--lead-text)",
                margin: 0,
              }}
            >
              An experimental governance-event ledger with model-assisted
              classification. The public feed reflects the most recent completed
              run and does not establish a continuous measure of governance
              change. Numeric effects remain experimental pending representative
              validation and independent review.
              {pulse.status === "beta" ? " Currently in BETA." : ""}
            </p>
          </div>
        </div>
      </section>

      <div
        style={{
          height: 1,
          background: "var(--rule-hair)",
          margin: "var(--s-16) 0",
        }}
      />

      {/* "How it works" + "Methodology" prose — markdown body sliced
          to the range between those two anchors. */}
      <section className="editorial-section about-prose-howitworks">
        <MarkdownContent
          file="content/about.md"
          state={state as unknown as Record<string, unknown>}
          stats={null}
          slice={{ from: "how-it-works", to: "standing-posture" }}
        />
      </section>

      <div
        style={{
          height: 1,
          background: "var(--rule-hair)",
          margin: "var(--s-16) 0",
        }}
      />

      <section id="sources">
        <h2 className="page-heading" style={{ marginBottom: "var(--s-2)" }}>
          Data sources
        </h2>
        <p
          style={{
            fontSize: "var(--text-16)",
            color: "var(--ink-3)",
            lineHeight: "var(--lead-text)",
            marginBottom: "var(--s-6)",
          }}
        >
          {sourcesForDisplay.length > 0
            ? `Civica currently catalogues ${sourcesForDisplay.length} source records. `
            : "Civica catalogues named source records as the database is available. "}
          Reader surfaces show source and freshness context where the underlying
          record carries it.
        </p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
            gap: 1,
            background: "var(--surface-raised)",
            overflow: "visible",
          }}
        >
          {sourcesForDisplay.map((source) => (
            <div
              key={source.id}
              style={{
                background: "var(--surface-page)",
                padding: "var(--s-5) var(--s-6)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--s-2)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "var(--s-2)" }}>
                <h3
                  style={{
                    fontSize: "var(--text-18)",
                    fontWeight: "var(--weight-head)",
                    margin: 0,
                    color: "var(--ink-1)",
                  }}
                >
                  {source.name}
                </h3>
                <SourceDot
                  source={source.id}
                  retrievedAt={source.retrievedAt}
                />
              </div>
              <p
                style={{
                  fontSize: "var(--text-16)",
                  color: "var(--ink-2)",
                  lineHeight: "var(--lead-text)",
                  margin: 0,
                }}
              >
                {source.description}
              </p>
              <span
                style={{
                  fontWeight: "var(--weight-label)",
                  fontSize: "var(--text-12)",
                  color: "var(--ink-2)",
                }}
              >
                {source.license}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div
        style={{
          height: 1,
          background: "var(--rule-hair)",
          margin: "var(--s-16) 0",
        }}
      />

      <section>
        <h2 className="page-heading" style={{ marginBottom: "var(--s-2)" }}>
          Provenance
        </h2>
        {/* PUBLIC_CLAIM: methodology.provenance-coverage */}
        <p
          style={{
            fontSize: "var(--text-16)",
            color: "var(--ink-2)",
            lineHeight: "var(--lead-text)",
            marginBottom: "var(--s-5)",
            maxWidth: 720,
          }}
        >
          Source indicators appear on supported resolver-backed facts and data
          tables; compact summaries do not all expose the same detail. The
          current audit finds {PROVENANCE_COVERAGE_SUMMARY.complete} of{" "}
          {PROVENANCE_COVERAGE_SUMMARY.total} compact renderer classes ({" "}
          {PROVENANCE_COVERAGE_SUMMARY.percent}%) provide source, date or
          vintage, and rights context on the surface itself. See the{" "}
          <Link href="/methodology/approach#reader-pages">
            measured coverage and named exceptions
          </Link>
          .
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--s-3)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--s-3)" }}>
            <span
              className="source-dot source-dot--live"
              data-source=""
              data-date=""
            />
            <span
              style={{
                fontSize: "var(--text-16)",
                color: "var(--ink-2)",
              }}
            >
              Filled square: a source that is still updated
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--s-3)" }}>
            <span
              className="source-dot source-dot--frozen"
              data-source=""
              data-date=""
            />
            <span
              style={{
                fontSize: "var(--text-16)",
                color: "var(--ink-2)",
              }}
            >
              Open square: a fixed edition, such as the CIA World Factbook
              archive of January 2026
            </span>
          </div>
          <div
            style={{
              fontSize: "var(--text-14)",
              color: "var(--ink-3)",
              marginTop: "var(--s-2)",
              maxWidth: 720,
            }}
          >
            A figure Civica chose between publishers opens a card of its own.
            Point at it, tap it, or press Enter to see why it was chosen, what
            the other publishers give and for which year, the editions and
            their terms, and whether the figure is under review. Two dots after
            a figure mean that two publishers differ for the same year.
          </div>
        </div>
      </section>

      <div
        style={{
          height: 1,
          background: "var(--rule-hair)",
          margin: "var(--s-16) 0",
        }}
      />

      {/* "Standing posture" + "Open and free" prose — markdown body
          sliced from `standing-posture` to end of file. */}
      <section className="editorial-section about-prose-outro">
        <MarkdownContent
          file="content/about.md"
          state={state as unknown as Record<string, unknown>}
          stats={null}
          slice={{ from: "standing-posture" }}
        />
      </section>

      <div
        style={{
          height: 1,
          background: "var(--rule-hair)",
          margin: "var(--s-16) 0",
        }}
      />

      <section
        id="project-disclosure"
        className="editorial-section"
      >
        <h2 className="page-heading">Project funding and independence</h2>
        {PROJECT_DISCLOSURE_PUBLIC_SECTIONS.map((section) => (
          <section
            key={section.id}
            aria-labelledby={`project-disclosure-${section.id}`}
          >
            <h3 id={`project-disclosure-${section.id}`}>{section.heading}</h3>
            <p>{section.text}</p>
          </section>
        ))}
        <p>
          Effective {PROJECT_DISCLOSURE.effectiveOn}. The next scheduled review
          is {PROJECT_DISCLOSURE.nextScheduledReviewOn}; the record is also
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

      <div
        style={{
          height: 1,
          background: "var(--rule-hair)",
          margin: "var(--s-16) 0",
        }}
      />

      <footer className="editorial-footer-nav">
        <Link href="/about/advisory-board">Advisory board →</Link>
        <Link href="/civica-index/methodology">Civica Index methodology →</Link>
        <Link href="/methodology">Methodology overview →</Link>
      </footer>
      </div>
    </>
  );
}
