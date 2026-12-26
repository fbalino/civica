import type { Metadata } from "next";
import Link from "next/link";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import { DataTable } from "@/components/editorial/DataTable";
import { Disclosure } from "@/components/editorial/Disclosure";
import { LinkRows } from "@/components/editorial/LinkRows";
import { ReadOn } from "@/components/content/ReadOn";
import { SourceSteps } from "@/components/sources/SourceSteps";
import { LiveComparison } from "./LiveComparison";
import { loadMethodExamples, type LoadedMethodExample } from "@/lib/factbook/reconcile/method-examples";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { getSiteStats, type SiteStats } from "@/lib/content/site-stats";
import { getFactKey } from "@/lib/factbook/reconcile/fact-keys";
import { STEPS_IN_BRIEF } from "@/lib/factbook/reconcile/reader-language";
import {
  reconciliation,
  tier1Publishers,
  nsoWave1,
  nsoTarget,
  disputeSla,
} from "@/lib/content/site-state";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { formatPublicDate, formatPublicNumber } from "@/lib/i18n/presentation";
import { Notice } from "@/components/editorial/Notice";
import "@/app/styles/routes/reconciliation.css";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

// Worked Example 1 (Argentina inflation) derives its threshold from the
// fact-keys registry rather than retyping it, so the prose can never drift
// from the actual resolver guard. Fails loudly at build time if the
// registry entry disappears, rather than silently falling back to a
// hardcoded number.
const INFLATION_MATERIAL_ERROR_PP_THRESHOLD =
  getFactKey("inflation_rate")?.materialErrorPpThreshold;
const PUBLIC_DEBT_MATERIAL_ERROR_PP_THRESHOLD = getFactKey(
  "public_debt_pct_gdp",
)?.materialErrorPpThreshold;
if (
  INFLATION_MATERIAL_ERROR_PP_THRESHOLD === undefined ||
  PUBLIC_DEBT_MATERIAL_ERROR_PP_THRESHOLD === undefined
) {
  throw new Error(
    "Reconciliation methodology page expects inflation_rate and public_debt_pct_gdp to declare materialErrorPpThreshold in fact-keys.ts",
  );
}

// Frozen worked-example rows (methodology v0.2-beta, vintage 2026-Q1) —
// named so the resolver-outcome prose can compute the gap rather than
// retyping it.
const ARGENTINA_INFLATION_WORLD_BANK_PCT_2024 = 219.88;
const ARGENTINA_INFLATION_CIA_PCT_2022 = 73.1;
const ARGENTINA_INFLATION_GAP_PP =
  Math.round(
    (ARGENTINA_INFLATION_WORLD_BANK_PCT_2024 - ARGENTINA_INFLATION_CIA_PCT_2022) *
      100,
  ) / 100;

const tier1Shipped = tier1Publishers.filter((p) => p.shipped);
const nsoActive = nsoWave1.filter((n) => n.status === "in-progress");
const nsoDeferred = nsoWave1.filter((n) => n.status === "deferred");
const nsoActiveNames = nsoActive.map((n) => n.name);
const nsoActiveNamesProse = nsoActiveNames.join(", ");

// Compose the headline-publisher prose from `tier1Publishers`. Picks the
// first four shipped publishers by short-name and counts the rest, so
// "the World Bank, IMF, UN, WHO, and seven others" stays in sync with
// `tier1Publishers` without hand-editing this prose every time a Tier-1
// orchestrator lands or is scrapped.
const tier1ShippedShortNames = tier1Shipped.map((p) => p.shortName);
const tier1HeadlineFour = tier1ShippedShortNames.slice(0, 4);
const tier1HeadlineRemaining = Math.max(
  0,
  tier1ShippedShortNames.length - tier1HeadlineFour.length,
);
const tier1HeadlineProse = `${tier1HeadlineFour.join(", ")}, and ${tier1HeadlineRemaining} others`;

export const metadata: Metadata = {
  title: `Factbook Reconciliation Methodology (${reconciliation.version})`,
  description: `How Civica chooses one figure per country fact across the CIA Factbook, ${tier1Shipped.length} multilateral publishers, ${nsoActive.length} national statistical offices, and Wikidata — accepted sources, selection rules, quarterly releases, and worked examples.`,
  alternates: {
    canonical:
      "https://civicaatlas.org/country/methodology/reconciliation",
  },
};

const SECTIONS = [
  { id: "how-civica-chooses", label: "The rule in brief" },
  { id: "what-this-is", label: "What this is" },
  { id: "live-examples", label: "The rules at work" },
  { id: "scope", label: "Scope" },
  { id: "sources", label: "Sources" },
  { id: "resolver", label: "Selection rules" },
  { id: "value-types", label: "Measurement vs projection" },
  { id: "cia-vintage", label: "CIA vintage stamps" },
  { id: "multi-canonical", label: "Scopes" },
  { id: "two-fact-keys", label: "Split measures" },
  { id: "vintaging", label: "Vintaging" },
  { id: "source-dot", label: "Reading a source mark" },
  { id: "editorial-canonical", label: "Preferred publisher" },
  { id: "canonical-flips", label: "Changes of publisher" },
  { id: "disputes", label: "Disputes" },
  { id: "replication", label: "Replication" },
  { id: "version-policy", label: "Version policy" },
  { id: "citing", label: "Citing this methodology" },
];

const GROUPS = [
  {
    name: "Group A — Slow-changing identity facts",
    about: "These facts barely move from year to year. Wording matters and readers cite them by name.",
    examples:
      "Capital, official short and long names, ISO 2/3 codes, currency code, official languages, total area in square kilometres, time zones, internet TLD, calling code.",
    rule: "CIA wording wins. Wikidata can override only when CIA is empty and the Wikidata claim has a Tier-1 or Tier-2 reference. Any silent override of a non-empty CIA value is a bug — the dispute path is the only way through.",
  },
  {
    name: "Group B — Fast-changing quantitative facts",
    about: "These are the figures most likely to be stale on the frozen CIA file. Freshness is the priority.",
    examples:
      "Population, GDP nominal and PPP, GDP per capita, GDP growth, inflation, public debt as % of GDP, unemployment, life expectancy, electricity generation by source, internet users, CO2 emissions.",
    rule: "The fresher allow-listed source wins, subject to a material-error guard and a reference-quality floor. CIA is preserved as an alternate even when superseded.",
  },
  {
    name: "Group C — Categorical and structural facts",
    about: "These age slowly and Wikidata’s reference graph is thinnest here.",
    examples:
      "Government type (raw CIA string), chief of state title, electoral system, suffrage age, legal system family, religion breakdown, ethnic group breakdown, climate type, terrain summary, natural resources, land use breakdown.",
    rule: "CIA wins, full stop. The exception is census-derived breakdowns (religion, ethnicity) where a recent national census from an allow-listed national statistical office crosses a defined threshold; that triggers a dispute, never a silent swap.",
  },
] as const;

export default async function ReconciliationMethodologyPage() {
  // Soft-fail: page should still render if the DB is unreachable, with
  // generic prose in place of live counts. Mirrors the canonical pattern
  // at src/app/(reader)/methodology/approach/page.tsx.
  let stats: SiteStats | null = null;
  let examples: LoadedMethodExample[] = [];
  let heldOn = "";
  try {
    const [siteStats, live] = await Promise.all([getSiteStats(), loadMethodExamples()]);
    stats = siteStats;
    examples = live.examples;
    heldOn = formatPublicDate(live.readAt.toISOString(), "long");
  } catch (error) {
    // With a configured database a failed read aborts the cached render so
    // the last good page stays served (PLT-033).
    rethrowDatabaseFailure(error);
    stats = null;
  }

  // Headline reconciled fact-keys and the live per-fact-key publisher count
  // (max distinct sources any single country carries). Derived from the DB
  // rather than hardcoded so the counts and their ordering never drift.
  const HEADLINE_FACT_KEYS: Array<{ key: string; label: string }> = [
    { key: "unemployment_rate_pct", label: "unemployment rate" },
    { key: "population_total", label: "population" },
    { key: "inflation_rate", label: "inflation rate" },
    { key: "gdp_real_growth_rate", label: "GDP real growth rate" },
    { key: "life_expectancy_years", label: "life expectancy" },
    { key: "public_debt_pct_gdp", label: "public-debt ratio" },
  ];
  const factKeyMaxSources = stats?.factKeyMaxSources ?? null;
  const headlineFactKeyProse = factKeyMaxSources
    ? HEADLINE_FACT_KEYS.map((f) => ({
        label: f.label,
        count: factKeyMaxSources[f.key] ?? 0,
      }))
        .filter((f) => f.count > 0)
        .sort((a, b) => b.count - a.count)
        .map((f) => `${f.label} (${f.count})`)
        .join(", ")
    : null;

  // The fact with the most publishers opens the page; the others follow as rows.
  const lead = examples.find(({ frozen }) => frozen === "example-usa-life-expectancy") ?? examples[0];
  const others = examples.filter((example) => example !== lead);

  return (
    <MethodologyLayout
      header={{
        title: "Factbook Reconciliation",
        breadcrumbs: [{ label: "Methodology", href: "/methodology" }, { label: "Reconciliation" }],
        description: (
          <>
            How Civica chooses one figure when publishers disagree, and how to check the choice.
          </>
        ),
      }}
      facts={[
        <>Methodology {reconciliation.version}, in <a href="#version-policy">perpetual beta</a></>,
        <>First v1 vintage {reconciliation.firstVintage}</>,
        <>Updated {formatPublicDate(reconciliation.lastUpdated, "long")}</>,
      ]}
      items={examples.length > 0 ? SECTIONS : SECTIONS.filter(({ id }) => id !== "live-examples")}
    >
      <section className="editorial-section" id="how-civica-chooses">
        <h2>How Civica chooses a figure</h2>
        <p>
          Publishers often report different figures for the same country and measure, because they measure at different dates, use different definitions or copy one another. Reconciliation is Civica&rsquo;s set of fixed rules for choosing the one a page shows, so that a reader can see why it was chosen and what the others say. The rules are in beta: no one outside the project has reviewed them, and they change only by new, numbered versions. Every figure goes through the same six steps below, and the figures that were not chosen are kept and shown beside it.
        </p>
        <div className="reconciliation-steps">
          <SourceSteps steps={[...STEPS_IN_BRIEF]} />
        </div>
      </section>

      <section className="editorial-section" id="what-this-is">
        <h2>What this is</h2>
        <p className="document-lede">
          A set of fixed rules that choose the value a page shows, called the canonical value, when publishers disagree.
        </p>
        {lead ? (
          <div className="reconciliation-lead">
            <h3>{lead.place}. Records held on {heldOn}</h3>
            <LiveComparison panel={lead.panel} place={lead.place} size="figure" />
          </div>
        ) : null}
        <p>
          Civica&apos;s factbook draws on multiple sources for the same
          underlying fact. The CIA World Factbook is comprehensive but
          stopped updating in January 2026. Wikidata is fresh but its
          claims vary in quality. Multilateral statistical agencies
          ({tier1HeadlineProse}) publish official or established international
          series but cover narrower fact sets. National statistical offices
          ({nsoActiveNamesProse}) publish official national statistics and
          often release them faster than multilateral datasets. For any
          given country and fact — Argentina&apos;s inflation,
          Brazil&apos;s population, the United Kingdom&apos;s
          consumer-price index — Civica may hold several candidate
          values from different sources, each with its own measurement
          date and reference chain.
        </p>
        <p>
          Reconciliation picks one value to show, keeps the rest in view, and sends disagreements that look like data errors or contested changes to a person. The rules are deterministic and use no language model and no confidence scores, so anyone with the same inputs and the same list of accepted sources must be able to reproduce the choice.
        </p>
        <p>
          The database currently holds{" "}
          {stats
            ? `${formatPublicNumber(stats.totalFacts)} rows across ${stats.distinctFactKeys} measures and ${stats.activeSources} active sources`
            : "rows across the measures and active sources it tracks"}
          .{" "}
          {headlineFactKeyProse
            ? `The measures with the most publishers, counted for the best-covered country, are ${headlineFactKeyProse}.`
            : "Economic and demographic measures such as unemployment, population, inflation, and life expectancy have the most publishers."}
        </p>
      </section>

      {others.length > 0 ? (
        <section className="editorial-section" id="live-examples">
          <h2>The rules at work</h2>
          <p>
            The same comparison for {others.length} more facts, each of them hard in its own way. The rules chose every figure below from the records held on {heldOn}, and the sentence beside each comparison is its
            reason. The worked examples further down are different: they are frozen at{" "}
            {reconciliation.firstVintage}, so their figures can differ from these.
          </p>
          <div className="reconciliation-examples">
            {others.map(({ place, factKey, shows, frozen, panel }) => (
              <section key={`${place}-${factKey}`} aria-label={`${place}: ${shows}`}>
                <header>
                  <h3>
                    {place}. {shows}
                  </h3>
                  <a href={`#${frozen}`}>
                    Frozen example<span className="sr-only"> for {place}: {shows}</span>
                  </a>
                </header>
                <LiveComparison panel={panel} place={place} size="row" id={`live-${frozen}`} />
              </section>
            ))}
          </div>
        </section>
      ) : null}

      <section className="editorial-section" id="scope">
        <h2>Scope</h2>
        <p>
          Each measure, such as total population or inflation, is assigned in advance to one of three groups. The group determines how much a newer figure counts against a more authoritative one.
        </p>

        <DataTable
          caption="The three groups of facts"
          captionHidden
          narrow="stack"
          rows={GROUPS}
          rowKey={({ name }) => name}
          columns={[
            { id: "group", label: "Group", cell: ({ name, about }) => (<>{name}<span className="data-table__meta">{about}</span></>) },
            { id: "examples", label: "Examples", cell: ({ examples: facts }) => facts },
            { id: "default", label: "Default", cell: ({ rule }) => rule },
          ]}
        />

        <Disclosure summary={<h3>Out of scope</h3>}>
        <p>
          Reconciliation does not cover judgment claims —
          regime classification, human-rights status, contested
          geopolitical labels, &ldquo;is X a democracy.&rdquo; Each of
          these has a named primary source with its own published
          ingestion path:{" "}
          <Link href="/civica-index/methodology">Civica Index</Link>{" "}
          dimension scores (V-Dem, Freedom House, World Bank WGI,
          Transparency CPI),{" "}
          <Link href="/civica-conditions/methodology">Civica Conditions</Link>{" "}
          inputs (UNDP HDI, Global Peace Index, World Bank economic indicators),{" "}
          <Link href="/civica-index/methodology/pulse">Civica Pulse</Link>{" "}
          events, the Bjornskov-Rode / CGV regime taxonomy, and
          constitutional text from the Constitute Project.
          Officeholders (heads of state, heads of government) and
          party seat counts are also out of scope — they have
          their own collection process, which is older than these rules.
        </p>
        </Disclosure>

        <Disclosure summary={<h3>Country coverage policy</h3>}>
        <p>
          Civica&rsquo;s coverage policy follows the UN member-state
          and observer-state set, including the Holy See and
          Palestine, and also includes statistical entities with a
          user-assigned ISO 3166-1 code that the World Bank and IMF
          treat as distinct units, such as Kosovo. This mirrors the
          country lists used by Our World in Data, the World Bank, the
          UN Statistical Division, UNDP, and V-Dem. Civica makes no
          editorial claim about any country&rsquo;s sovereignty or
          recognition status — the coverage floor is &ldquo;what UN
          agencies and the World Bank treat as a country,&rdquo; not
          Civica&rsquo;s own judgment.
        </p>
        <p>
          For Palestine, two parallel records exist: territory-level
          CIA Factbook entries for the West Bank and Gaza Strip
          (preserving the Factbook&rsquo;s separate prose for each
          territory) sit alongside a unified <code>PSE</code> row that
          acts as the iso3-keyed reconciliation target for World
          Bank, IMF, WHO, UNDP, UNESCO, and V-Dem data. Kosovo is
          included under the user-assigned ISO code <code>XKX</code>,
          following World Bank, IMF, and UNDP practice. Western
          Sahara, Hong Kong, and other CIA Factbook territory entries
          remain in the database with their Factbook content but
          without iso3 codes — they receive only Civica&rsquo;s CIA
          Factbook treatment because Tier-1 publishers do not write
          separate rows for them.
        </p>
        </Disclosure>

      </section>

      <section className="editorial-section" id="sources">
        <h2>Sources</h2>
        <p>
          A Wikidata claim is accepted only if its references — via
          the <code>P248</code> &ldquo;stated in&rdquo; property or
          the <code>P854</code> reference URL — point to an entry on the list of accepted sources, or allowlist. Its entries are organised in four
          tiers; the full list lives in{" "}
          <Link href="https://github.com/fbalino/civica/blob/main/src/lib/factbook/reconcile/source-allowlist.ts">
            <code>src/lib/factbook/reconcile/source-allowlist.ts</code>
          </Link>{" "}
          and is the single source of truth — both the schema and the
          resolver import from it.
        </p>

        <Disclosure summary={<h3>
          Tier 1 — Multilateral statistical agencies ({tier1Shipped.length}{" "}
          active)
        </h3>}>
        <ul>
          <li>
            <Link href="https://data.worldbank.org">World Bank Open Data</Link>{" "}
            — selected World Development Indicators.
          </li>
          <li>
            <Link href="https://www.imf.org">International Monetary Fund</Link>{" "}
            — World Economic Outlook (WEO).
          </li>
          <li>
            <Link href="https://unstats.un.org">United Nations Statistics Division</Link>{" "}
            — UN World Population Prospects + UNData portal.
          </li>
          <li>
            <Link href="https://hdr.undp.org">UNDP Human Development Reports</Link>{" "}
            — HDI domain.
          </li>
          <li>
            <Link href="https://www.who.int/data/gho">WHO Global Health Observatory</Link>{" "}
            — preferred publisher for health indicators.
          </li>
          <li>
            <Link href="https://uis.unesco.org">UNESCO Institute for Statistics</Link>{" "}
            — preferred publisher for literacy and education.
          </li>
          <li>
            <Link href="https://stats.oecd.org">OECD.Stat</Link> —
            OECD-member scope.
          </li>
          <li>
            <Link href="https://www.fao.org/faostat">FAO FAOSTAT</Link>{" "}
            — agriculture domain.
          </li>
          <li>
            <Link href="https://ilostat.ilo.org">ILO ILOSTAT</Link>{" "}
            — preferred publisher for unemployment (its modeled ILOEST estimates of the present are kept apart from measurements).
          </li>
          <li>
            <Link href="https://ec.europa.eu/eurostat">Eurostat</Link>{" "}
            — preferred for the EU-27 and EFTA-4 only, the first case of a publisher preferred within a scope.
          </li>
          <li>
            <Link href="https://stats.wto.org">WTO Stats</Link> —
            preferred publisher for merchandise trade (a separate measure from the World Bank&rsquo;s total of goods and services).
          </li>
        </ul>
        <p>
          The International Energy Agency was scoped for v1 and{" "}
          <strong>scrapped on May 4, 2026</strong> after legal review:
          the IEA Terms of Use restrict redistribution to no more than five data
          points on an &ldquo;occasional, ad-hoc basis,&rdquo; which
          is incompatible with Civica&rsquo;s quarterly schedule and broad
          cross-country redistribution model. No commercial budget was
          allocated to upgrade. The audit trail for the scrap
          decision is preserved as an internal resolution document;
          the v1 commitment is the {tier1Shipped.length} active
          publishers above.
        </p>
        </Disclosure>

        <Disclosure summary={<h3>
          Tier 2 — National statistical offices ({nsoActive.length} of{" "}
          {nsoWave1.length} active)
        </h3>}>
        <p>
          The methodology page enumerated {nsoWave1.length} NSOs by name
          during early design. {nsoActive.length} are live in v1 and{" "}
          {nsoDeferred.length} are not included yet, for the reasons given
          below. New NSOs are added on demand — when a
          measure for a specific country has no Tier-1 coverage, an NSO
          publishes the relevant official national series, or readers ask for
          it. The
          long-term goal is roughly {nsoTarget.min}–{nsoTarget.max} NSO
          domains, which subsequent NSO waves will pursue. Every addition
          triggers a methodology version bump.
        </p>
        <ul>
          <li>
            <strong>US Census Bureau</strong> (live) — ACS 1-Year +
            Decennial; population, unemployment, urbanisation
            indicators for the United States.
          </li>
          <li>
            <strong>ONS-UK</strong> (live) — public time-series API;
            population, CPIH inflation, GDP real growth, unemployment
            for the United Kingdom.
          </li>
          <li>
            <strong>INSEE-FR</strong> (live) — SDMX-XML; population,
            inflation, GDP, unemployment for France. First
            non-English-language NSO precedent.
          </li>
          <li>
            <strong>Statistics Canada</strong> (live) — Web Data
            Service; population, inflation, GDP, unemployment for
            Canada.
          </li>
          <li>
            <strong>IBGE-BR</strong> (live) — SIDRA REST; population,
            IPCA inflation, PNADC unemployment, real GDP growth for
            Brazil. First Portuguese-only NSO precedent.
          </li>
          <li>
            <strong>Stats SA</strong> (live) — reads PDF releases through
            Anthropic SDK native PDF support; population, CPI
            inflation, QLFS unemployment, quarterly GDP for South
            Africa. First PDF-extraction NSO precedent.
          </li>
          <li>
            <strong>Destatis-DE</strong> (not included yet) — its
            Genesis-Online API needs an account that is created by hand and
            reviewed, which Civica&rsquo;s unattended syncs cannot do.
            Eurostat republishes Destatis figures within weeks, on a
            harmonized method, so Germany is covered through Eurostat. It can be added once that account step can be automated or done by hand.
          </li>
          <li>
            <strong>NBS-Nigeria</strong> (not included yet) — the National
            Bureau of Statistics&rsquo; terms of use forbid redistribution
            without a written agreement, and it offers no public API. Nigeria
            is covered by the World Bank, IMF, UN and UNDP.
          </li>
        </ul>
        </Disclosure>

        <Disclosure summary={<h3>Tier 3 — CIA World Factbook</h3>}>
        <p>
          The CIA file is public-domain and remains the default for
          identity facts (Group A) and categorical facts (Group C),
          regardless of what Wikidata claims. It is treated as
          frozen-as-of January 2026.
        </p>
        </Disclosure>

        <Disclosure summary={<h3>Tier 4 — Wikidata as a structured route to sources</h3>}>
        <p>
          A Wikidata claim is never &ldquo;self-citing&rdquo; for our
          purposes. What we trust is the Tier-1 or Tier-2 source the
          claim points at; Wikidata is the structured query path. A
          Wikidata claim with no allow-listed reference is rejected
          when it is collected and is never stored as a candidate.
        </p>
        </Disclosure>

        <Disclosure summary={<h3>Explicitly rejected references</h3>}>
        <p>
          Wikidata claims whose only references are
          imported-from-Wikipedia (<code>P143</code>), Wikipedia
          itself, generic news aggregators (Worldometers,
          Statista&rsquo;s free tier), personal blogs, social media,
          self-published advocacy NGO claims for facts they are not
          the primary source of, or a Wikidata mirror of CIA Factbook
          (we want the primary CIA file directly). A claim with
          multiple references is accepted if at least one reference
          is on the allowlist; a majority is not required.
        </p>
        </Disclosure>

      </section>

      <section className="editorial-section" id="resolver">
        <h2>The selection rules</h2>
        <p>
          For one country and one measure, the rules return the value to show together with every other value held, called the alternates. They are applied in order. If only one source row exists for a
          fact, that value is used. Otherwise the rules below apply
          by group.
        </p>
        <p>
          For Groups A and C, when sources agree within tolerance
          (within 2% for counts, within 0.5 percentage points for
          rates, exact match for strings after Unicode normalisation),
          CIA is preferred when present. For Group B, agreement does not end the comparison — even when CIA and a
          fresher source agree within tolerance, the fresher
          allow-listed source wins and CIA is preserved as an
          alternate. This is because freshness is the whole point for
          fast-changing facts.
        </p>
        <p>When sources disagree, two guards apply for Group B:</p>
        <ul>
          <li>
            <strong>Material-error rejection.</strong> A fresher value
            differing from the older one by more than a per-category
            &ldquo;impossible&rdquo; threshold (population &gt; 50%
            in a year, GDP nominal in USD &gt; 80%, inflation and
            public-debt ratios &gt; 300 percentage points) is rejected as likely
            data corruption or a unit-of-measure error. A dispute row
            is created and the value shown before stays until
            reviewed.
          </li>
          <li>
            <strong>Reference-quality floor.</strong> The fresher
            source must have at least one Tier-1 or Tier-2 reference.
            A Wikidata claim whose references are all rejected per
            the allowlist cannot win even if it is fresher.
          </li>
        </ul>
        <p>
          These ordered rules are versioned as{" "}
          <code>source-precedence/v1</code>. Every choice now carries a machine-readable record of its steps: which rows were eligible, how measurements and forecasts were separated, which producer was selected, which precedence rule applied, the results of the checks and the year used for the final choice. Public API provenance returns the same trace,
          so <code>fresher_winner</code> is no longer the only explanation a
          reader receives.
        </p>
        {lead ? (
          <div className="reconciliation-steps">
            <h3>The six steps, for the {lead.place} figure above</h3>
            <SourceSteps steps={lead.panel.comparison.steps} />
          </div>
        ) : null}
        <p>
          <strong>
            Frozen worked examples — methodology {reconciliation.firstVintageVersion},
            vintage {reconciliation.firstVintage}.
          </strong>{" "}
          The eight examples that follow record the rows and outcomes from that frozen release; they are not live database
          readouts, and their figures do not change. Each illustrates a
          distinct reconciliation pattern: which source is chosen and which
          stay as alternates. Every value was checked against the rules before publication.
        </p>

        <Disclosure summary={<h3 id="example-argentina-inflation">
          Worked example 1 — Argentina inflation, a hyperinflation-scale
          swing
        </h3>}>
        <p>
          <strong>Pattern.</strong> Group B, newer source wins, under a
          higher material-error threshold reserved for measures that can swing sharply. <code>inflation_rate</code> and{" "}
          <code>public_debt_pct_gdp</code> both carry a{" "}
          {INFLATION_MATERIAL_ERROR_PP_THRESHOLD}{" "}
          percentage-point
          material-error ceiling — wider than the ceiling on most
          Group B percentage fact-keys — because genuine hyperinflation and sovereign-debt-crisis episodes can move a country&rsquo;s
          reading by more than 100 percentage points in a single year
          without that swing being a data error.
        </p>
        <p>
          <strong>Frozen example rows.</strong> The World Bank reports{" "}
          {ARGENTINA_INFLATION_WORLD_BANK_PCT_2024}% (2024). The IMF
          World Economic Outlook reports 7.5% (2031, tagged as a
          projection). The CIA World Factbook reports{" "}
          {ARGENTINA_INFLATION_CIA_PCT_2022}% (2022, frozen).
        </p>
        <p>
          <strong>Outcome.</strong> The World Bank&rsquo;s{" "}
          {ARGENTINA_INFLATION_WORLD_BANK_PCT_2024}% (2024) is shown, with the reason code{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>. The
          gap between the World Bank&rsquo;s reading and the CIA&rsquo;s
          frozen {ARGENTINA_INFLATION_CIA_PCT_2022}% reading is{" "}
          {ARGENTINA_INFLATION_GAP_PP} percentage points — within the{" "}
          {INFLATION_MATERIAL_ERROR_PP_THRESHOLD} pp threshold for this measure, so the fresher reading is accepted rather than
          rejected as implausible. The CIA value moves to alternate.
        </p>
        <p>
          <strong>Story.</strong> Argentina&rsquo;s inflation went from
          about {ARGENTINA_INFLATION_CIA_PCT_2022}% in 2022 to about{" "}
          {ARGENTINA_INFLATION_WORLD_BANK_PCT_2024}% by 2024 during a
          real hyperinflation episode, not a data-entry mistake.{" "}
          <code>inflation_rate</code> and{" "}
          <code>public_debt_pct_gdp</code> carry the wider{" "}
          {INFLATION_MATERIAL_ERROR_PP_THRESHOLD} pp ceiling specifically
          so that genuine hyperinflation- and debt-crisis-scale swings
          pass the material-error check instead of leaving an out-of-date figure on the page. Under this rule the World Bank&rsquo;s newer measurement is accepted and the CIA&rsquo;s older one becomes an alternate.
        </p>
        </Disclosure>

        <Disclosure summary={<h3 id="example-usa-life-expectancy">
          Worked example 2 — United States life expectancy, preferred publisher and newest figure
        </h3>}>
        <p>
          <strong>Pattern.</strong> The preferred publisher for a subject is named even when a newer figure is the one shown. Two
          honest answers to two different questions: <em>who measured
          this</em> versus <em>what&rsquo;s the most recent
          measurement</em>.
        </p>
        <p>
          <strong>Frozen example rows.</strong> The World Bank reports 78.89
          years (2024). The CIA reports 80.9 years (2024, frozen).
          WHO Global Health Observatory reports 76.37 years (2021),
          recorded as the preferred publisher for health. UN WPP reports 77.05 years
          (2024). UNDP HDI reports 79.30 years (2023). Wikidata
          reports 77.0 years (2022).
        </p>
        <p>
          <strong>Outcome.</strong> UN WPP&rsquo;s 77.05
          (2024) is shown, with the reason code{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>.
          Multiple Tier-1 publishers (UN, World Bank, CIA) all carry
          a 2024 reading; under <code>source-precedence/v1</code>, equal-vintage
          ties resolve deterministically by source precedence (national office,
          then UN Data and primary producers ahead of republishers, Wikidata,
          and the archived Factbook). The alternates panel
          shows WHO 76.37 (2021), labelled as the preferred publisher,
          alongside the World Bank, CIA, UNDP, and Wikidata rows.
        </p>
        <p>
          <strong>Story.</strong> WHO is the preferred publisher for{" "}
          <code>life_expectancy_years</code> because nearly every
          other major publisher republishes WHO&rsquo;s underlying
          GHO methodology. But WHO&rsquo;s last release for the
          United States was 2021 on its publisher cycle; UN, the
          World Bank, and the CIA all have 2024 readings that are
          fresher. The rules show the newest plausible figure, and the source card names the preferred publisher beside it. When WHO publishes a 2024 figure, the page will return to WHO without any change of method. The section &ldquo;Preferred publisher and displayed value&rdquo; below explains this further.
        </p>
        </Disclosure>

        <Disclosure summary={<h3 id="example-growth-methodology">
          Worked example 3 — GDP growth, mixed measurement
          methodologies
        </h3>}>
        <p>
          <strong>Pattern.</strong> Growth-methodology comparability
          rule, which applies only to <code>gdp_real_growth_rate</code>.
          Publishers report GDP growth on different measurement bases,
          and the raw numbers are <em>not</em> directly comparable. Each
          source row carries a <code>growth_methodology</code> label
          &mdash; <code>annual_yoy</code> (the comparable default; World
          Bank, IMF, Eurostat, and most national statistics offices),{" "}
          <code>four_quarter_accumulated_yoy</code> (Brazil&rsquo;s IBGE),
          and <code>qoq_seasonally_adjusted</code> (South
          Africa&rsquo;s Stats SA). The rules read this label so that the figure shown is comparable.
        </p>
        <p>
          <strong>The rule.</strong> When two or more publishers cover
          the same country on this measure and at least one reports
          annual year-on-year while at least one reports on a different
          basis, the rules prefer the annual-YoY publisher &mdash;{" "}
          <em>unless</em> the non-annual publisher is more than twelve
          months fresher. A single quarter&rsquo;s quarter-on-quarter
          print should not outrank the comparable annual figure everyone
          else uses, but a genuinely more recent specialised measurement
          still wins.
        </p>
        <p>
          <strong>Brazil (rule fires).</strong> IBGE reports 2.3% on a
          four-quarter accumulated basis (2025); the World Bank reports
          3.4% annual year-on-year (2024). The IBGE figure is exactly
          twelve months fresher &mdash; not <em>more than</em> twelve
          &mdash; so the comparable annual-YoY World Bank value is shown, with the reason code{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>. IBGE
          stays on the source card, labelled with its
          four-quarter methodology.
        </p>
        <p>
          <strong>South Africa (specialised publisher held).</strong>{" "}
          Stats SA reports 0.4% quarter-on-quarter, seasonally adjusted
          (2025); the World Bank reports 0.5% annual year-on-year
          (2024). Stats SA is roughly two years fresher &mdash; well
          past the twelve-month edge &mdash; so it stays on the page, with the reason code{" "}
          <code>decisionReason=&apos;incumbent_held&apos;</code>. Beside
          the reconciled figure the country page shows an info tip whose
          text reads &ldquo;Quarter-on-quarter, seasonally adjusted &mdash;
          growth from the previous quarter, not directly comparable to
          annual figures,&rdquo; and the full basis is recorded on the source card. The reader is never handed a number measured
          on an undisclosed basis.
        </p>
        </Disclosure>

        <Disclosure summary={<h3 id="example-uk-inflation">
          Worked example 4 — United Kingdom inflation, NSO override
        </h3>}>
        <p>
          <strong>Pattern.</strong> A national statistical office wins on a
          fresher measurement and also wins an equal-vintage tie for its own
          country.
        </p>
        <p>
          <strong>Frozen example rows.</strong> ONS-UK reports 3.9% CPIH (2025).
          The World Bank reports 3.27% (2024). The IMF reports 2.0%
          (2031, projected). The CIA reports 3.3% (2024, frozen).
        </p>
        <p>
          <strong>Outcome.</strong> ONS-UK&rsquo;s 3.9%
          (2025) is shown, with the reason code{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>. CPIH
          (the UK&rsquo;s statistical concept that includes
          owner-occupied housing) has been the ONS headline measure
          since 2017.
        </p>
        <p>
          <strong>Story.</strong> ONS publishes UK inflation 3–9 months
          ahead of the World Bank or IMF, so freshness decides this example.{" "}
          Being the preferred publisher is a label and does not affect the choice. When dates are equal, the registered
          national statistical office takes the tie for its own country. The
          same rule applies to the active national offices:{" "}
          {nsoActiveNamesProse}. CPI as a separate ONS measure is not carried yet; only CPIH is.
        </p>
        </Disclosure>

        <Disclosure summary={<h3 id="example-sa-unemployment">
          Worked example 5 — South Africa unemployment, PDF-extraction NSO
        </h3>}>
        <p>
          <strong>Pattern.</strong> A source read from PDF files — PDF
          extraction via the Anthropic SDK&rsquo;s native PDF support.
          Stats SA has no API; its data ships as monthly and
          quarterly PDF releases at stable URLs. The methodology is
          to read the table with a language model set to give the same output each time, not with text patterns.
        </p>
        <p>
          <strong>Frozen example rows.</strong> Stats SA reports 31.4% (Q4
          2025, with <code>as_of=2025-12-31</code>) from the LU1 row
          of Quarterly Labour Force Survey Table A. The World Bank
          reports 32.39% (2025). ILO ILOSTAT reports 32.59% (2027,
          tagged as an ILOEST nowcast projection — not considered). The IMF reports 31.9% (2031, projected).
          The CIA reports 33.2% (2024, frozen). Wikidata holds an
          older 27.2% (2018) claim.
        </p>
        <p>
          <strong>Outcome.</strong> Stats SA&rsquo;s 31.4%
          (Q4 2025) is shown, with the reason code{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>.
        </p>
        <p>
          <strong>Story.</strong> Stats SA publishes the Quarterly
          Labour Force Survey (P0211) as a 5 MB PDF at a stable URL
          pattern. Civica uses a Claude Haiku call with{" "}
          <code>temperature: 0</code> to extract the LU1 row of Table A into a fixed structure, which avoids text patterns that break when the publisher changes its layout.
          The same pattern applies to inflation (P0141) and quarterly
          GDP growth (P0441). The pattern is reusable for any future
          statistics office that publishes PDF files rather than a
          machine-readable API.
        </p>
        </Disclosure>

        <Disclosure summary={<h3 id="example-imf-projection">
          Worked example 6 — IMF projection vs measurement
        </h3>}>
        <p>
          <strong>Pattern.</strong> The <code>value_type</code>{" "}
          partition. IMF WEO ships forward projections through the
          current year + 5 years. Where any measurement exists for a country and measure, the figure shown must be a measurement. A forecast is shown only when no measurement exists
          (e.g., <code>fiscal_balance_pct_gdp</code> for IMF-only
          countries).
        </p>
        <p>
          <strong>
            Frozen example rows for Argentina population_total.
          </strong>{" "}
          The CIA reports 45,418,096 with a{" "}
          <code>(2025 est.)</code> stamp — a current-year nowcast, so
          its <code>data_vintage_year</code> normalizes to 2024 (see{" "}
          <a href="#cia-vintage">CIA vintage stamps</a> below). The
          World Bank reports 45,696,160 (2024, measured). UN WPP
          reports 45,696,160 (2024, measured — bit-exact match to the
          World Bank because the World Bank republishes UN WPP). The
          IMF reports 50,394,000 (2031, projected). Wikidata holds an
          older 44,938,712 (2019, measured) claim.
        </p>
        <p>
          <strong>Outcome.</strong> Two distinctions decide this case. First, the IMF&rsquo;s 50.4 M (2031 projection) is
          set aside because it is a forecast; it appears on the source card labelled <em>(projected)</em>. Second, among
          the surviving measurements the CIA&rsquo;s{" "}
          <code>(2025 est.)</code> nowcast is aged to its 2024
          measurement vintage, so it no longer outranks the UN WPP 2024
          reading it was derived from. UN WPP&rsquo;s 45,696,160 (2024)
          is shown, with the reason code{" "} <code>decisionReason=&apos;fresher_winner&apos;</code> (the World Bank republishes the identical value); the CIA reading
          becomes an alternate with its published{" "}
          <code>(2025 est.)</code> stamp intact.
        </p>
        <p>
          <strong>Story.</strong> Every stored row is marked <code>measured</code> or <code>projected</code>, which stops a forecast for a future year from outranking a current measurement. IMF rows are classified by year:{" "}
          <code>fact_year &gt; current_year → projected</code>. Measurements are considered first, and IMF forecasts appear on the source card marked as forecasts. The underlying methodology is documented further
          in the &ldquo;Measurement vs projection&rdquo; section below.
        </p>
        </Disclosure>

        <Disclosure summary={<h3 id="example-brazil-population">
          Worked example 7 — Brazil population, six publishers, IBGE
          override
        </h3>}>
        <p>
          <strong>Pattern.</strong> NSO override layered over
          multi-publisher disagreement that is methodologically real,
          not an error.
        </p>
        <p>
          <strong>Frozen example rows.</strong> IBGE reports 213,421,040
          (2025), tagged{" "}
          recorded as the preferred publisher for Brazil.
          The CIA reports 221,359,387 (2025, frozen). The World Bank
          reports 211,998,573 (2024). UN WPP reports 211,998,573
          (2024, bit-exact match — World Bank republishes UN). The
          IMF reports 216,988,990 (2031, projected). Wikidata holds
          an older 203,062,512 (2022) claim.
        </p>
        <p>
          <strong>Outcome.</strong> IBGE&rsquo;s 213.4 M
          (2025) is shown, with the reason code{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>. The
          CIA&rsquo;s 221.4 M (2025) is the second-place alternate.
        </p>
        <p>
          <strong>Story.</strong> Brazil shows several of these rules at once: the same fact has six values from five publishers,
          all at different vintages and using slightly different
          methodology. IBGE is shown because it is the freshest
          measurement from the country&rsquo;s own statistical office.
          The CIA&rsquo;s 221.4 M (2025) is a CIA Factbook 2025
          projection that diverges from IBGE&rsquo;s 213.4 M actual
          estimate by about 3.7%, reflecting different underlying
          demographic models. UN/WB&rsquo;s 211.99 M (2024) is one
          year older. The IMF&rsquo;s 216.99 M (2031) is a forecast.
          The source card shows all six rows with their method, year and publisher&rsquo;s role.
        </p>
        </Disclosure>

        <Disclosure summary={<h3 id="example-marshall-islands">
          Worked example 8 — Marshall Islands population, dispute
          resolved (only the losing row demoted)
        </h3>}>
        <p>
          <strong>Pattern.</strong> The disputes system, correctly
          resolved. A material-error gap — about 118% between the
          CIA&rsquo;s value and the World Bank&rsquo;s — was raised as
          a dispute rather than silently averaged, because the
          disagreement reflects a genuine definitional split, not a
          typo. A reviewer adjudicated the pair; resolving a dispute
          demotes only the <em>losing</em> row, leaving every other source in view.
        </p>
        <p>
          <strong>Frozen example rows.</strong> The CIA reports 82,011 with a{" "}
          <code>(2024 est.)</code> stamp. The World Bank reports 37,548
          (2024). UN WPP reports 37,548 (2024, bit-exact match). The
          IMF reports 33,000 (2031, projected). Wikidata holds an older
          53,127 (2017) claim. The reviewer resolved the dispute in
          favour of the resident-population figure, so the CIA row — the
          losing party — is demoted (<code>status=&apos;demoted&apos;</code>);
          the other four sources stay active.
        </p>
        <p>
          <strong>Outcome.</strong> With the CIA outlier set aside, the rules choose among the remaining values: UN WPP and the World Bank both report 37,548 (2024,
          the reviewer&rsquo;s value), so the incumbent UN WPP
          measurement holds via{" "}
          <code>decisionReason=&apos;incumbent_held&apos;</code> and the
          fact is no longer flagged <code>(disputed)</code>. The
          CIA&rsquo;s 82,011 stays demoted — recorded for the
          provenance trail, but excluded from the pick; the IMF
          projection and the older Wikidata claim remain visible as alternates. The disputes log is at{" "}
          <Link href="/country/methodology/reconciliation/disputes">
            /country/methodology/reconciliation/disputes
          </Link>
          .
        </p>
        <p>
          <strong>Story.</strong> The gap is a genuine multi-source
          disagreement, not a data-entry mistake. The CIA&rsquo;s
          82,011 follows an accounting that counts the large Marshallese
          diaspora holding permanent right of residency under the
          Compact of Free Association with the United States; the World
          Bank and UN&rsquo;s 37,548 follows resident-population
          accounting. Both methodologies are defensible, which is why
          the disagreement surfaced as a dispute in the first place
          rather than being averaged away. Resolving it removes only the
          value the reviewer rejected and preserves the rest of the
          source set — including the CIA reading, demoted rather than
          deleted — so the full provenance trail stays inspectable.
        </p>
        </Disclosure>

      </section>

      <section className="editorial-section" id="value-types">
        <h2>Measurement vs projection</h2>
        <p>
          Some publishers — most prominently the IMF World Economic
          Outlook and the ILO ILOEST nowcasts — ship rows whose{" "}
          <code>as_of</code> date is in the future, because the row is
          a forward projection rather than a historical measurement.
          Where any measurement exists for a country and measure, the figure shown must be a measurement. Every row is marked <code>measured</code> or <code>projected</code>, measurements are considered first, and a forecast is shown only as a fallback (the IMF&rsquo;s{" "}
          <code>fiscal_balance_pct_gdp</code> for countries with no
          alternate publisher is the one case). The detailed reasoning is in an unpublished working document; the rule that a future year means a forecast (<code>fact_year &gt; current_year → projected</code>) is applied when each publisher&rsquo;s data are collected.
        </p>
        <p>
          The source card therefore always shows the IMF forecast beside the chosen measurement, marked as a forecast. Worked
          Example 6 above (Argentina population) illustrates this.
        </p>
      </section>

      <section className="editorial-section" id="cia-vintage">
        <h2>CIA vintage stamps</h2>
        <p>
          A CIA World Factbook entry carries a prose-derived vintage
          stamp such as <code>(2025 est.)</code>. For most measures that year is when the measurement was taken, and the rules treat it as the age of the row. Five demographic measures are the documented exception:
          population, birth rate, death rate, population growth rate, and
          median age. CIA&rsquo;s published methodology constructs these
          as current-year <em>estimates</em> built from the prior
          year&rsquo;s reference data — chiefly the UN World Population
          Prospects and, for the United States, US Census Bureau
          projections. The <code>(2025 est.)</code> label on those rows
          is a republication and projection year, not the year the
          measurement was taken.
        </p>
        <ReadOn subject="CIA vintage stamps">
        <p>
          Left unadjusted, that stamp reads as fresher than a primary
          publisher&rsquo;s actual measurement carrying a one-year-older
          date — so the CIA nowcast would win the comparison over the measurement it was derived from. To keep the real measurement on the page, Civica records a
          derived measurement year in a dedicated{" "}
          <code>data_vintage_year</code> field for exactly those five demographic measures, set to one year before CIA&rsquo;s prose
          stamp — but only where that stamp carries the{" "}
          <code>(YYYY est.)</code> estimate qualifier. A bare{" "}
          <code>(YYYY)</code> reading is a real measurement in that year,
          not a nowcast off prior-year data — a small-territory census such
          as the Falkland Islands, Norfolk Island, or Vatican City — and
          keeps its stamp unchanged. The comparison of ages uses <code>data_vintage_year</code> when present and otherwise the publisher&rsquo;s{" "}
          <code>as_of</code> / <code>fact_year</code> stamp.
        </p>
        <p>
          CIA&rsquo;s original stamp is never overwritten. The Factbook
          row keeps its published <code>fact_year</code> and{" "}
          <code>as_of</code> exactly as issued; the measurement year lives
          alongside it in <code>data_vintage_year</code>, and the source card still shows the CIA reading with its own label.
          Every other CIA measure — and any of the five with no year
          stamp to derive from — leaves <code>data_vintage_year</code>{" "}
          empty and keeps CIA&rsquo;s stamp as its age, with this caveat. The correction is a statement about data vintage, not a
          judgement about CIA&rsquo;s reliability: the Factbook is a
          high-quality reference, and this simply records the republication
          posture its own documentation describes.
        </p>
        <p>
          The practical effect is concentrated in the demographic stack.
          For the United States, for instance, population and median age
          resolve to the US Census Bureau&rsquo;s current measurement
          rather than CIA&rsquo;s later projection of it; for countries
          without a national statistical office in this layer, the same five measures come from the UN or World Bank measurement CIA
          nowcasts from. Worked Example 7 above (Brazil population) shows this with a national statistics office involved.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="multi-canonical">
        <h2>Preferred publishers with different scopes</h2>
        <p>
          Sometimes two or three publishers are each preferred for the same measure within a stated scope. Eurostat is preferred for EU-27 + EFTA-4
          jurisdictions on macroeconomic indicators and the IMF globally; ONS-UK for the United Kingdom and the World Bank globally; IBGE for Brazil, with the IMF and World Bank still preferred globally. Each row records the scope in which its publisher is preferred, so that no publisher has to be demoted for the same measure.
        </p>
        <ReadOn subject="Preferred publishers with different scopes">
        <p>
          This matters because the source card will sometimes mark two or three rows as <em>preferred</em>,
          each labelled with its scope. A reader inspecting
          Germany&rsquo;s GDP growth sees Eurostat marked as preferred (EU+EFTA), the World Bank as preferred (global) and the IMF row as a forecast. These labels do not change how the value is chosen; they tell the reader who is authoritative where.
        </p>
        <p>
          The arrangement began with the OECD&rsquo;s member-only scope on <code>public_debt_pct_gdp</code>, was formalised for Eurostat and was then extended to national statistics offices, each for its own country. Worked Example 4 (UK inflation) above illustrates it.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="two-fact-keys">
        <h2>Splitting one measure into two</h2>
        <p>
          A different methodology question arises when two publishers
          measure <em>different things</em> under similar names. When
          this happens, Civica records two separate measures instead of treating one figure as an alternative to the other.
        </p>
        <ReadOn subject="Splitting one measure into two">
        <p>
          The first established case is trade aggregates. The World
          Trade Organization publishes{" "}
          <code>exports_merchandise_usd</code> — goods crossing
          borders, no services. The World Bank publishes{" "}
          <code>exports_goods_services_usd</code> — goods plus
          commercial services. For the United States in 2024, the WTO
          figure is about $2.06 trillion and the World Bank figure is
          about $3.19 trillion — a $1.1 trillion gap that exactly
          matches the missing services component. The two numbers are
          not &ldquo;approximately the same exports figure with
          different vintages&rdquo;; they are exports and
          exports-plus-services. The methodologically correct answer
          is that both are displayed, clearly labelled, side by side.
          The same split applies to imports.
        </p>
        <p>
          A second case is already split in the UK debt series: ONS-UK&rsquo;s
          Public-Sector Net Debt excluding public-sector banks
          (<code>public_debt_psnd_pct_gdp</code>, the UK statistical concept)
          sits alongside the harmonised{" "}
          <code>public_debt_pct_gdp</code> measure (IMF General-Government
          Gross Debt, Maastricht-style). ONS&rsquo;s PSND excludes public-sector
          banks and applies UK-specific accounting; the IMF measure
          applies harmonised international accounting. Keeping them as two related measures avoids mixing series that cannot be compared and shows both on the
          United Kingdom page.
        </p>
        <p>
          The shape mirrors what reference institutions like Our
          World in Data already do: when two upstream publishers
          measure genuinely different things, show both with accurate labels.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="vintaging">
        <h2>Vintaging</h2>
        <p>
          Each <code>country_facts</code> row carries the upstream
          measurement date (<code>as_of</code>), our retrieval date,
          and the upstream dataset version where known (e.g.{" "}
          <code>World Bank WDI 2026Q3</code>,{" "}
          <code>CIA Factbook 2026-01-frozen</code>,{" "}
          <code>IMF WEO 2026 April</code>,{" "}
          <code>ONS UK 2026Q2</code>,{" "}
          <code>IBGE SIDRA 2026Q2</code>,{" "}
          <code>Stats SA 2026Q2</code>). On top of those per-row
          upstream vintages, Civica freezes a quarterly{" "}
          <strong>reconciled-fact vintage</strong>. From methodology
          v0.3-beta onward, the release contains every candidate the rules received in a standard form, a fingerprint (hash) of each source or observation, of the code that read it and of the rules’ code, and an immutable pointer from
          each winner back to its candidate row. The cadence is{" "}
          <strong>15 days after each calendar quarter end</strong>:
          15 January, 15 April, 15 July, 15 October at 04:00 UTC. The
          T+15 day buffer gives publishers with quarter-end releases
          time to finish their normal cadence before the cut.
        </p>
        <ReadOn subject="Vintaging">
        <p>The vintage label format is:</p>
        <p>
          <code>
            Civica Atlas Reconciled v&lt;methodology_version&gt; — vintage &lt;YYYY-Qn&gt;
          </code>
        </p>
        <p>
          The first frozen v1 vintage is{" "}
          <strong>
            <code>
              Civica Atlas Reconciled {reconciliation.firstVintageVersion} — vintage{" "}
              {reconciliation.firstVintage}
            </code>
          </strong>
          , cut on{" "}
          {formatPublicDate(reconciliation.firstVintageCutDate, "long")}. It preserves the values shown, but predates the keeping of every candidate and is marked <code>canonical_only_legacy</code> in API and
          export metadata. The choices in it cannot be replayed in full.
          The first complete-candidate cut is{" "}
          <code>Civica Atlas Reconciled v0.3-beta — vintage 2026-Q2</code>.
          The methodology version is embedded in the
          label so any cited vintage value carries the rules that
          produced it. When methodology revises to the next version,
          the next vintage label embeds it, and the{" "}
          {reconciliation.version} vintages remain stable as historical
          citations.
        </p>
        <p>
          Pinning a citation to a specific vintage gives the reader a
          value that does not move. If the upstream World Bank
          revises a 2024 GDP figure six months later, that revision
          lands in a new vintage; the prior snapshot is unchanged.
          Civica stores vintages uniformly, while displays can filter
          quarters where nothing materially changed so readers do not
          need to scroll past silent vintages.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="source-dot">
        <h2>How to read a source mark</h2>
        <p>
          A figure that Civica chose between publishers is a control: point
          at it, tap it, or press Enter to open its source card. Any other
          sourced value carries a small square, whose shape says whether
          its source is still updated:
        </p>
        <ul>
          <li>
            <strong>Filled square.</strong> The publisher still updates the
            source. The words on hover, focus, or tap give the source name,
            its terms, and when Civica read it.
          </li>
          <li>
            <strong>Open square.</strong> The source is a fixed edition (the
            CIA Factbook after January 2026, for example).
          </li>
          <li>
            <strong>Two dots.</strong> Two publishers print different
            figures for the year shown.
          </li>
          <li>
            <strong>Under review.</strong> These words follow a figure with
            an open dispute. The page keeps showing the earlier value while the dispute is open.
          </li>
        </ul>
        <p>
          The source card gives the reason this value is shown, the records
          on one scale, and a line for every source row Civica holds for
          that fact: the one shown, the alternates, forecasts with a shape
          of their own, and rejected rows with the reason. Each publisher
          links to its reference, records that repeat one producer say so,
          and &ldquo;Every step&rdquo; lists the six steps,
          the editions read, their terms, and any published change. The
          foot of the card carries the methodology version.
        </p>
        <p>
          On country Almanac pages, multi-year series (inflation,
          public debt, GDP variants, unemployment, military
          expenditure, current-account balance, exports, imports) lead
          with the reconciled figure, its publisher, and its year, with
          the CIA World Factbook&rsquo;s figure and year-by-year run
          shown beneath so historical context stays intact.
        </p>
      </section>

      <section className="editorial-section" id="editorial-canonical">
        <h2>Preferred publisher and displayed value</h2>
        <p>
          Sometimes the publisher Civica regards as the authority for a subject is not the source whose number ends up
          on the country page. This is intentional. Civica separates
          two questions:
        </p>
        <ul>
          <li>
            <strong>Who measured this?</strong> The preferred publisher, which Civica names for the measure and its scope. For health facts
            like life expectancy and infant mortality, that is the
            World Health Organization (WHO). For trade
            (merchandise), the World Trade Organization. For
            unemployment, the International Labour Organization. For
            literacy, UNESCO. For HDI, UNDP. Civica records this on the source row.
          </li>
          <li>
            <strong>What&rsquo;s the most recent measurement?</strong>{" "}
            The displayed value, the newest plausible figure from any accepted source, chosen by date. The source card shows the preferred publisher beside it, labelled.
          </li>
        </ul>
        <ReadOn subject="Preferred publisher and displayed value">
        <p>
          When the preferred publisher also has the newest figure, both questions have the same answer. But preferred publishers often release
          on slow cycles — the UN Population Division refreshes its
          World Population Prospects dataset every two years, and the
          WHO GHO ships life-expectancy on a similar slow cadence.
          While that cycle runs, fresher data from the CIA, the
          World Bank, or an NSO may sit on the same fact and win on
          freshness. The country page shows the newest value, and the source card shows the preferred publisher beside it.
          Worked Example 2 above (United States life expectancy,
          where UN WPP&rsquo;s 77.05 (2024) wins display
          while WHO remains the preferred publisher with 76.37 (2021)) is the clearest case.
        </p>
        <p>
          The frozen {reconciliation.firstVintage} example shows the same
          pattern on Brazil&rsquo;s population. At that cut, Civica held six
          values for that fact, each from a
          different publisher, each with a different measurement
          date: IBGE 213,421,040 (2025) — the NSO winner; the CIA
          221,359,387 (2025); the World Bank 211,998,573 (2024); UN
          WPP 211,998,573 (2024, bit-exact match); the IMF
          216,988,990 (2031, projected); Wikidata 203,062,512 (2022).
          The UN is the preferred publisher for population because nearly
          every other source — including the World Bank — derives
          its number from UN WPP. IBGE wins on freshness in 2025
          because the country&rsquo;s own statistical office
          publishes ahead of the UN&rsquo;s two-yearly revision. When the UN publishes the next one, the page will return to the UN without any change of method.
        </p>
        <p>
          These are answers to two different questions,{" "}
          <em>who measured this</em>, and{" "}
          <em>what&rsquo;s the most recent measurement</em>. so a country page can show a national office&rsquo;s value while the source card names the UN or WHO as preferred publisher.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="canonical-flips">
        <h2>Changes of preferred publisher, and shared producers</h2>
        <p>
          Two further cases explain labels on a source card that might otherwise look odd.
        </p>
        <ReadOn subject="Changes of preferred publisher, and shared producers">
        <p>
          <strong>A change of preferred publisher.</strong> When Civica begins to read a producer directly, for measures it had taken from a publisher that repeats that producer, the producer becomes the preferred publisher and the other an alternate. The values do not change;
          only the citation label moves.
        </p>
        <p>
          The flagship example: in early 2026, Civica read mean
          and expected years of schooling from the UN Development
          Programme&rsquo;s Human Development Report. UNDP HDR was
          marked as preferred because it was the only Tier-1 source Civica read for those two indicators. Civica later began to read the UNESCO Institute for Statistics directly. UNESCO is the original producer — UNDP republishes UNESCO&rsquo;s
          figures as inputs to the HDI composite. UNESCO therefore became the preferred publisher, and the UNDP rows were relabelled as alternates. Same values, same
          citation count, more accurate attribution.
        </p>
        <p>
          <strong>Shared producers.</strong> A few measures are computed by two independent Tier-1 publishers using a method they developed together. Both are then preferred, since neither copies the other.
        </p>
        <p>
          The first such case is{" "}
          <code>health_expenditure_pct_gdp</code>: the WHO Global
          Health Expenditure Database (broad global coverage) and the OECD
          System of Health Accounts (OECD members and participating SHA
          partners) both apply the SHA-2011 methodology
          jointly developed by WHO, OECD, and Eurostat. Their
          numerators (current health expenditure summed across all
          financing schemes) and denominators (GDP at market prices)
          come from the same primary national health-account
          submissions; values converge to within ~0.1 percentage
          points and the small remaining noise reflects GDP-revision
          pickup timing rather than real methodological disagreement.
          The newer plausible row is shown, and the source card marks both as preferred within their coverage.
        </p>
        <p>
          This differs from the case of different scopes above: here the two publishers are jointly responsible for how the measurement is made.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="disputes">
        <h2>Disputes</h2>

        <p>
          A dispute row is opened automatically when a numeric
          disagreement exceeds the material-error guard, when a name or category in Group A or Group C would have had to be replaced without review, when a claim falls outside plausible bounds, or when a Wikidata claim flips from
          non-deprecated to deprecated rank for a value in use.
        </p>
        <LinkRows
          rows={[
            {
              href: "/country/methodology/reconciliation/disputes",
              title: "Browse the public disputes log",
              text: "Every open, resolved, and auto-resolved conflict the rules flagged — with source attribution, outcomes, and the reviewer’s methodology rationale where one was recorded. Filter by status, kind, measure, and more.",
            },
          ]}
        />
        <ReadOn subject="Disputes">
        <p>
          The full dispute log is public and read-only, at{" "}
          <Link href="/country/methodology/reconciliation/disputes">
            /country/methodology/reconciliation/disputes
          </Link>{" "}
          — every open dispute, every resolved dispute, the system
          actions taken on each, and the methodology rationale where
          one was recorded. Reviewer identity is redacted; the submitter&rsquo;s personal details are removed. The Marshall Islands population case
          (Worked Example 8 above) is a live entry in that log.
        </p>
        <p>
          Readers can also file a dispute manually. Atlas and factbook
          record issues use the{" "}
          <Link href="/report-data-issue">/report-data-issue</Link>{" "}
          form, which records the exact country, entity, field, release,
          and displayed source and returns an intake receipt. Index and
          Pulse methodology or event disputes use{" "}
          <Link href="/civica-index/corrections">
            /civica-index/corrections
          </Link>
          . Each submission joins a queue for review.
        </p>
        <p>
          A reviewer sees both
          values, both citations, both measurement dates, a diff
          highlight, and the proposed action with its reason, and can accept the proposal, choose a specific source instead or hold the case for investigation. Every action is logged with the state before and after, the reviewer&rsquo;s identity and any notes.
        </p>
        <p>
          A daily job at 02:30 UTC re-evaluates every open <code>material_error</code> dispute against the current rules. If they no longer raise the dispute because the governing threshold or underlying values
          no longer produce a conflict, the job marks it{" "}
          <code>resolved_auto_stale</code> with an audit-log row. Group A, Group C, and plausible-bounds disputes are{" "}
          <em>never</em> auto-resolved — identity and categorical
          conflicts always require human eyes.
        </p>
        </ReadOn>
        <p>
          Resolution targets — these are targets, not gates; the page keeps showing the earlier value while a dispute is open:
        </p>
        <ul>
          <li>
            Numeric disagreements with both sources Tier-1 —{" "}
            {disputeSla.group.B_tier1} days.
          </li>
          <li>
            Group A identity overrides — {disputeSla.group.A} days.
          </li>
          <li>
            Group C breakdown overrides — {disputeSla.group.C} days.
          </li>
          <li>
            Values outside plausible bounds (likely data corruption)
            —{" "}
            {disputeSla.group.plausibility === 1
              ? "1 day"
              : `${disputeSla.group.plausibility} days`}
            , since these are usually faults in collection rather than questions about the data.
          </li>
        </ul>
      </section>

      <section className="editorial-section" id="replication">
        <h2>Replication</h2>
        <p>
          The same inputs always give the same result. A third party can reproduce a release that kept every candidate from its exported
          offline package without contacting a publisher or Civica&rsquo;s database.
        </p>
        <ReadOn subject="Replication">
        <p>The deterministic inputs are:</p>
        <ul>
          <li>
            The database schema at the release&rsquo;s git tag.
          </li>
          <li>
            The list of accepted sources at the same git tag —{" "}
            <code>src/lib/factbook/reconcile/source-allowlist.ts</code>.
            The list does not change within a version of the method; the
            git history is its change log.
          </li>
          <li>
            The scripts that collect the source rows: from the CIA file, from Wikidata by SPARQL query, and from each agency and national statistics office.
          </li>
          <li>
            The selection code at the same git tag —{" "}
            <code>src/lib/factbook/reconcile/resolver.ts</code>.
          </li>
          <li>
            The script and scheduled job that write each quarterly release.
          </li>
          <li>
            The candidate snapshot. Each input, in a standard form, carries an exact content hash and the version of the code that read it. Where that code retained
            an upstream payload hash, the candidate points to it; older rows
            without one use a clearly typed normalized-observation hash rather
            than claiming a raw payload archive exists.
          </li>
        </ul>
        <p>
          The selection rules call no language model. A language model can summarise a
          dispute for an operator, and a language model set to repeat its output is used when collecting data for the Stats SA PDF-extraction case
          (Worked Example 5 above), but the choice of value is made by fixed logical and numerical rules alone.
        </p>
        <p>
          The repository command <code>npm run replay:reconciliation-release</code>{" "}
          exports a release with all its candidates and replays the choices from the
          compressed local package with network access disabled. The first-quarter release holds only the values shown; it remains stable for citation, but its missing alternates cannot be reconstructed honestly and are not
          presented as replayable.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="version-policy">
        <h2>Versions and beta status</h2>
      <Notice tone="warning">
        <strong>Methodology in perpetual beta.</strong> Changes to the method are published as new versions, starting from <code>{reconciliation.version}</code>, and no single event will end its beta status. Each quarterly vintage
        embeds the methodology version that produced it, so a
        citation pinned to{" "}
        <code>
          Civica Atlas Reconciled {reconciliation.firstVintageVersion} — vintage{" "}
          {reconciliation.firstVintage}
        </code>{" "}
        is stable: the underlying rules are tied to the label.
      </Notice>
        <p>
          Civica keeps versioned working records of its main decisions, including peer grouping, the separation of forecasts from measurements, the split of trade measures, the material-error thresholds and the release schedule. These records improve internal
          auditability but have not all been published or independently reviewed.
        </p>
        <p>
          The method stays in beta indefinitely. A new version marks a refinement, not the end of beta, because the rules will keep changing as publishers and measures are added and as outside reviewers comment. No date is set for leaving beta.
        </p>
        <ReadOn subject="Versions and beta status">
        <p>
          What this does <em>not</em> mean: vintaged data is not
          unstable. The vintage label embeds the methodology version,
          so a reader citing{" "}
          <code>
            Civica Atlas Reconciled {reconciliation.firstVintageVersion} — vintage{" "}
            {reconciliation.firstVintage}
          </code>{" "}
          gets a value that does not move and is unambiguously tied
          to the {reconciliation.firstVintageVersion} rules. When methodology
          revises to a successor version, the new vintage label
          carries that version; the {reconciliation.firstVintageVersion} vintages
          remain as stable historical citations.
        </p>
        <p>
          External review is an explicit goal of the project. The {""}
          <Link href="/contact">contact form</Link> is the route in
          for reviewers — data-quality specialists, statistical
          agency staff, computational journalists, comparative
          politics scholars. A new version is issued when reviewers&rsquo; comments are adopted, and the working records keep the reasoning.
        </p>
        <p>
          Those records are unpublished working documents, available to academic reviewers on request, and a selection may be published later. The {""}
          <Link href="/methodology">methodology hub</Link> indexes
          the published methodology pages and summarises the
          unpublished corpus.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="citing">
        <h2>Citing this methodology</h2>
        <p>
          Three citation forms cover the common cases. Every form
          embeds the methodology version stamp, so a reader citing
          any vintage value gets a stable reference even after future
          methodology revisions.
        </p>

        <h3>Citing the methodology page itself</h3>
        <p>
          <em>
            Civica Atlas Reconciliation Methodology{" "}
            {reconciliation.version}. Civica Atlas, 2026.{" "}
            <Link href="https://civicaatlas.org/country/methodology/reconciliation">
              https://civicaatlas.org/country/methodology/reconciliation
            </Link>
            . Retrieved [date].
          </em>
        </p>

        <h3>Citing a single reconciled fact</h3>
        <p>
          <em>
            Civica Atlas (2026). [Country] [fact], vintage Civica
            Atlas Reconciled {reconciliation.firstVintageVersion} — vintage{" "}
            {reconciliation.firstVintage}. Sourced from [primary
            publisher]. Methodology {reconciliation.firstVintageVersion}.
          </em>
        </p>
        <p>
          Worked example, the Argentina inflation case (Worked
          Example 1 above):
        </p>
        <p>
          <em>
            Civica Atlas (2026). Argentina inflation rate, vintage
            Civica Atlas Reconciled {reconciliation.firstVintageVersion} — vintage{" "}
            {reconciliation.firstVintage}. Sourced from World Bank
            World Development Indicators 2026Q3 (2024 reading:
            219.88%). Methodology {reconciliation.firstVintageVersion}.
          </em>
        </p>

        <h3>Citing a frozen vintage of the entire reconciled atlas</h3>
        <p>
          <em>
            Civica Atlas Reconciled {reconciliation.version} — vintage{" "}
            {reconciliation.firstCompleteCandidateVintage}. Civica Atlas, 2026.{" "}
            <Link href="https://civicaatlas.org/country/methodology/reconciliation">
              https://civicaatlas.org/country/methodology/reconciliation
            </Link>
            . Cut date:{" "}
            {formatPublicDate(reconciliation.firstCompleteCandidateCutDate, "long")}.
            Methodology version {reconciliation.version}.
          </em>
        </p>
        <p>
          (The earlier release, which holds only the values shown, is{" "}
          <code>
            Civica Atlas Reconciled {reconciliation.firstVintageVersion} — vintage{" "}
            {reconciliation.firstVintage}
          </code>
          , cut {formatPublicDate(reconciliation.firstVintageCutDate, "long")}.)
        </p>

        <p>
          The interactive citation widget below generates APA,
          BibTeX, and Chicago citations for this page in one click,
          each stamped with the reconciled vintage&rsquo;s cut date
          ({formatPublicDate(reconciliation.firstVintageCutDate, "long")}) as the data date.
        </p>

        <CiteAccordion
          subject={`Civica Atlas Reconciled ${reconciliation.firstVintageVersion} — vintage ${reconciliation.firstVintage}`}
          pageTitle="Factbook Reconciliation Methodology"
          url="https://civicaatlas.org/country/methodology/reconciliation"
          dataVintage={reconciliation.firstVintageCutDate}
          sourceNames={[
            "World Bank Open Data",
            "International Monetary Fund WEO",
            "United Nations Statistics Division",
            "UNDP Human Development Reports",
            "WHO Global Health Observatory",
            "UNESCO Institute for Statistics",
            "OECD.Stat",
            "FAO FAOSTAT",
            "ILO ILOSTAT",
            "Eurostat",
            "WTO Stats",
            "US Census Bureau",
            "ONS-UK",
            "INSEE-FR",
            "Statistics Canada",
            "IBGE-BR",
            "Stats SA",
            "CIA World Factbook (frozen January 2026)",
            "Wikidata",
          ]}
        />
      </section>

      <nav
        className="editorial-footer-nav"
        aria-label="Methodology navigation"
      >
        <Link href="/methodology">Methodology hub</Link>
        <Link href="/methodology/approach">How we approach data</Link>
        <Link href="/country">Countries</Link>
        <Link href="/country/methodology/reconciliation/disputes">
          Disputes log
        </Link>
        <Link href="/civica-index/methodology">
          Civica Index methodology
        </Link>
        <Link href="/civica-index/methodology/pulse">
          Pulse methodology
        </Link>
        <Link href="/civica-index/corrections">Corrections form</Link>
        <Link href="/policies#corrections">Corrections policy</Link>
        <Link href="/policies#retractions">Retraction policy</Link>
        <Link href="/policies#versioning">Versioning policy</Link>
        <Link href="/policies#known-limitations">Known limitations</Link>
      </nav>
    </MethodologyLayout>
  );
}
