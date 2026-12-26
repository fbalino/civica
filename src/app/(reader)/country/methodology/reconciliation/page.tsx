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
const nsoDeferred = nsoWave1.filter(
  (n) => n.status === "deferred" || n.status === "deferred-permanently",
);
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

// NBS-Nigeria status — per user resolution 2026-05-05, NBS-Nigeria is
// `deferred-permanently` (not `deferred` to v1.1). Compose the
// parenthetical from the live state so a future status change here
// updates both the prose and downstream filter buckets.
const nbsNigeria = nsoWave1.find((n) => n.id === "nbs_nigeria");
const nbsNigeriaParenthetical =
  nbsNigeria?.status === "deferred-permanently"
    ? "permanently deferred"
    : "deferred to v1.1";

// Destatis-DE status — short label drawn from `deferReason`. The state
// entry's `deferReason` opens with "Deferred to v1.1 — ..."; we surface
// just the short label here.
const destatisDe = nsoWave1.find((n) => n.id === "destatis_de");
const destatisDeParenthetical =
  destatisDe?.status === "deferred" ? "deferred to v1.1" : "deferred";

export const metadata: Metadata = {
  title: `Factbook Reconciliation Methodology (${reconciliation.version})`,
  description: `How Civica picks one canonical value per country fact across the CIA Factbook, ${tier1Shipped.length} multilateral publishers, ${nsoActive.length} national statistical offices, and Wikidata — source allowlist, resolver rules, vintaging, and worked examples.`,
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
  { id: "resolver", label: "The resolver" },
  { id: "value-types", label: "Measurement vs projection" },
  { id: "cia-vintage", label: "CIA vintage stamps" },
  { id: "multi-canonical", label: "Multi-canonical scope" },
  { id: "two-fact-keys", label: "Two-fact-key splits" },
  { id: "vintaging", label: "Vintaging" },
  { id: "source-dot", label: "Reading a source mark" },
  { id: "editorial-canonical", label: "Editorial vs displayed" },
  { id: "canonical-flips", label: "Canonical-flip handoffs" },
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
            How Civica picks one canonical value per country fact when multiple sources disagree, and how readers can
            audit the choice.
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
        <p className="document-lede">
          Every figure goes through the same six steps. The figures that were not chosen are kept and shown beside it.
        </p>
        <div className="reconciliation-steps">
          <SourceSteps steps={[...STEPS_IN_BRIEF]} />
        </div>
      </section>

      <section className="editorial-section" id="what-this-is">
        <h2>What this is</h2>
        <p className="document-lede">
          A rule-based system for picking one canonical value per country fact when multiple sources disagree.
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
          The reconciliation layer is the rule-based system that
          picks one value to display, preserves the rest for
          transparency, and escalates disagreements that look like
          data errors or contested changes. The rules are
          deterministic: no language model, no confidence scores, no
          convergence loops. A third party with our inputs and the
          source allowlist must be able to reproduce the choice.
        </p>
        <p>
          In the current live database, the canonical-fact layer holds{" "}
          {stats
            ? `${formatPublicNumber(stats.totalFacts)} rows across ${stats.distinctFactKeys} fact-keys and ${stats.activeSources} active sources`
            : "rows across the declared fact-keys and active sources"}
          .{" "}
          {headlineFactKeyProse
            ? `Current publisher depth is greatest for these reconciled fact-keys, counting the deepest single-country coverage per key: ${headlineFactKeyProse}.`
            : "Current publisher depth is greatest for economic and demographic fact-keys such as unemployment, population, inflation, and life expectancy."}
        </p>
      </section>

      {others.length > 0 ? (
        <section className="editorial-section" id="live-examples">
          <h2>The rules at work</h2>
          <p>
            The same comparison for {others.length} more facts, each of them hard in its own way. The resolver chose
            every figure below from the records held on {heldOn}, and the sentence beside each comparison is its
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
          We classify each fact into one of three groups by an explicit
          per-fact-key decision, not at runtime. The group determines
          how the resolver weights freshness against authority.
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
          The reconciliation layer does not govern judgment claims —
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
          purpose-built sync paths that predate this layer.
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
          the <code>P854</code> reference URL — point to an entry on
          the allowlist. Allowlist entries are organised in four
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
            — health indicators canonical.
          </li>
          <li>
            <Link href="https://uis.unesco.org">UNESCO Institute for Statistics</Link>{" "}
            — literacy and education canonical.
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
            — unemployment canonical (with measured-vs-projected
            partition for ILOEST nowcasts).
          </li>
          <li>
            <Link href="https://ec.europa.eu/eurostat">Eurostat</Link>{" "}
            — EU-27 + EFTA-4 scope; multi-canonical-with-scope-predicate
            origin pattern.
          </li>
          <li>
            <Link href="https://stats.wto.org">WTO Stats</Link> —
            merchandise trade canonical (with two-fact-key split
            against the World Bank&rsquo;s goods-and-services
            aggregate).
          </li>
        </ul>
        <p>
          The International Energy Agency was scoped for v1 and{" "}
          <strong>scrapped on May 4, 2026</strong> after legal review:
          the IEA Terms of Use restrict redistribution to no more than five data
          points on an &ldquo;occasional, ad-hoc basis,&rdquo; which
          is incompatible with Civica&rsquo;s quarterly cron and broad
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
          {nsoDeferred.length} are deferred with specific blockers (see
          per-NSO entries below). New NSOs are added on demand — when a
          fact-key for a specific country has no Tier-1 coverage, an NSO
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
            <strong>Stats SA</strong> (live) — PDF release ingest via
            Anthropic SDK native PDF support; population, CPI
            inflation, QLFS unemployment, quarterly GDP for South
            Africa. First PDF-extraction NSO precedent.
          </li>
          <li>
            <strong>Destatis-DE</strong> ({destatisDeParenthetical}) — the
            Genesis-Online API requires manual account creation with
            regulatory review, which falls outside Civica&rsquo;s
            unattended-cron architecture. Eurostat republishes
            Destatis figures within weeks at harmonised methodology,
            so Germany has Tier-1 coverage today via Eurostat.
            Destatis ships when the registration step is automated
            or manual provisioning becomes feasible.
          </li>
          <li>
            <strong>NBS-Nigeria</strong> ({nbsNigeriaParenthetical}) — the
            National Bureau of Statistics license forbids
            redistribution without a written partnership agreement,
            and the public API surface is unstable. Nigeria has World
            Bank, IMF, UN, and UNDP coverage; the NBS NSO channel
            ships when the license posture is renegotiated.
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

        <Disclosure summary={<h3>Tier 4 — Wikidata as a structured pipe</h3>}>
        <p>
          A Wikidata claim is never &ldquo;self-citing&rdquo; for our
          purposes. What we trust is the Tier-1 or Tier-2 source the
          claim points at; Wikidata is the structured query path. A
          Wikidata claim with no allow-listed reference is rejected
          at sync time and never enters the canonical store.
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
        <h2>The resolver</h2>
        <p>
          Given a country and a fact key, the resolver returns one
          canonical value plus the full list of alternates. Rules are
          evaluated in order. If only one source row exists for a
          fact, that value is used. Otherwise the rules below apply
          by group.
        </p>
        <p>
          For Groups A and C, when sources agree within tolerance
          (within 2% for counts, within 0.5 percentage points for
          rates, exact match for strings after Unicode normalisation),
          CIA is preferred when present. For Group B the resolver
          does not short-circuit on agreement — even when CIA and a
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
            is created and the prior canonical value remains until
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
          <code>source-precedence/v1</code>. Every canonical selection now
          carries a machine-readable decision trace covering row eligibility,
          the measurement/projection partition, the selected source family,
          the precedence rule, guard results, and the effective vintage used
          for the final choice. Public API provenance returns the same trace,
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
          The eight examples that follow record the rows and resolver
          outcomes from that frozen release; they are not live database
          readouts, and their figures do not change. Each illustrates a
          distinct reconciliation pattern: which source is chosen and which
          stay as alternates. Every value was probed against the resolver
          before this page shipped.
        </p>

        <Disclosure summary={<h3 id="example-argentina-inflation">
          Worked example 1 — Argentina inflation, a hyperinflation-scale
          swing
        </h3>}>
        <p>
          <strong>Pattern.</strong> Group B fresher-source-wins under an
          elevated material-error threshold reserved for high-volatility
          fact-keys. <code>inflation_rate</code> and{" "}
          <code>public_debt_pct_gdp</code> both carry a{" "}
          {INFLATION_MATERIAL_ERROR_PP_THRESHOLD}{" "}
          percentage-point
          material-error ceiling — wider than the ceiling on most
          Group B percentage fact-keys — because genuine hyperinflation
          and sovereign-debt-crisis episodes can move a country&rsquo;s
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
          <strong>Resolver outcome.</strong> The World Bank&rsquo;s{" "}
          {ARGENTINA_INFLATION_WORLD_BANK_PCT_2024}% (2024) wins
          canonical with{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>. The
          gap between the World Bank&rsquo;s reading and the CIA&rsquo;s
          frozen {ARGENTINA_INFLATION_CIA_PCT_2022}% reading is{" "}
          {ARGENTINA_INFLATION_GAP_PP} percentage points — within the{" "}
          {INFLATION_MATERIAL_ERROR_PP_THRESHOLD} pp threshold for this
          fact-key, so the fresher reading is accepted rather than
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
          clear the material-error guard instead of pinning the
          canonical pick to a stale reading. Under this rule the
          resolver accepts the World Bank&rsquo;s fresher measurement
          and moves the CIA&rsquo;s outdated reading to the alternates
          panel.
        </p>
        </Disclosure>

        <Disclosure summary={<h3 id="example-usa-life-expectancy">
          Worked example 2 — United States life expectancy, editorial
          canonical vs freshest
        </h3>}>
        <p>
          <strong>Pattern.</strong> Editorial-canonical assertion
          preserved alongside freshness-driven canonical pick. Two
          honest answers to two different questions: <em>who measured
          this</em> versus <em>what&rsquo;s the most recent
          measurement</em>.
        </p>
        <p>
          <strong>Frozen example rows.</strong> The World Bank reports 78.89
          years (2024). The CIA reports 80.9 years (2024, frozen).
          WHO Global Health Observatory reports 76.37 years (2021),
          tagged{" "}
          <code>civicaRole=&apos;canonical&apos;</code> as the
          editorial-domain authority. UN WPP reports 77.05 years
          (2024). UNDP HDI reports 79.30 years (2023). Wikidata
          reports 77.0 years (2022).
        </p>
        <p>
          <strong>Resolver outcome.</strong> UN WPP&rsquo;s 77.05
          (2024) wins canonical with{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>.
          Multiple Tier-1 publishers (UN, World Bank, CIA) all carry
          a 2024 reading; under <code>source-precedence/v1</code>, equal-vintage
          ties resolve deterministically by source precedence (national office,
          then UN Data and primary producers ahead of republishers, Wikidata,
          and the archived Factbook). The alternates panel
          renders WHO 76.37 (2021) labelled as the editorial canonical
          alongside the World Bank, CIA, UNDP, and Wikidata rows.
        </p>
        <p>
          <strong>Story.</strong> WHO is the editorial canonical for{" "}
          <code>life_expectancy_years</code> because nearly every
          other major publisher republishes WHO&rsquo;s underlying
          GHO methodology. But WHO&rsquo;s last release for the
          United States was 2021 on its publisher cycle; UN, the
          World Bank, and the CIA all have 2024 readings that are
          fresher. Civica&rsquo;s resolver picks the freshest
          within-envelope row, while the alternates panel discloses
          the editorial canonical alongside. When WHO ships its 2024
          release, the canonical pick will move back to WHO
          automatically — no methodology change needed. The longer
          expansion of this pattern lives in the &ldquo;Editorial
          canonical vs displayed value&rdquo; section below.
        </p>
        </Disclosure>

        <Disclosure summary={<h3 id="example-growth-methodology">
          Worked example 3 — GDP growth, mixed measurement
          methodologies
        </h3>}>
        <p>
          <strong>Pattern.</strong> Growth-methodology comparability
          rule, fact-key-scoped to <code>gdp_real_growth_rate</code>.
          Publishers report GDP growth on different measurement bases,
          and the raw numbers are <em>not</em> directly comparable. Each
          source row carries a <code>growth_methodology</code> label
          &mdash; <code>annual_yoy</code> (the comparable default; World
          Bank, IMF, Eurostat, and most national statistics offices),{" "}
          <code>four_quarter_accumulated_yoy</code> (Brazil&rsquo;s IBGE),
          and <code>qoq_seasonally_adjusted</code> (South
          Africa&rsquo;s Stats SA). The resolver reads this label to
          keep the canonical pick comparable.
        </p>
        <p>
          <strong>The rule.</strong> When two or more publishers cover
          the same country on this fact-key and at least one reports
          annual year-on-year while at least one reports on a different
          basis, the resolver prefers the annual-YoY publisher &mdash;{" "}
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
          &mdash; so the comparable annual-YoY World Bank value wins
          canonical with{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>. IBGE
          stays in the alternates panel, labelled with its
          four-quarter methodology.
        </p>
        <p>
          <strong>South Africa (specialised publisher held).</strong>{" "}
          Stats SA reports 0.4% quarter-on-quarter, seasonally adjusted
          (2025); the World Bank reports 0.5% annual year-on-year
          (2024). Stats SA is roughly two years fresher &mdash; well
          past the twelve-month edge &mdash; so it keeps the canonical
          pick with{" "}
          <code>decisionReason=&apos;incumbent_held&apos;</code>. Beside
          the reconciled figure the country page shows an info tip whose
          text reads &ldquo;Quarter-on-quarter, seasonally adjusted &mdash;
          growth from the previous quarter, not directly comparable to
          annual figures,&rdquo; and the full basis is recorded in the
          alternates panel. The reader is never handed a number measured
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
          <strong>Resolver outcome.</strong> ONS-UK&rsquo;s 3.9%
          (2025) wins canonical with{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>. CPIH
          (the UK&rsquo;s statistical concept that includes
          owner-occupied housing) has been the ONS headline measure
          since 2017.
        </p>
        <p>
          <strong>Story.</strong> ONS publishes UK inflation 3–9 months
          ahead of the World Bank or IMF, so freshness decides this example.{" "}
          <code>civicaRole=&apos;canonical&apos;</code> is editorial
          metadata, not a resolver input. When dates are equal, the registered
          national statistical office takes the tie for its own country. The
          same rule applies to the active national offices:{" "}
          {nsoActiveNamesProse}. CPI as a separate ONS measure is
          deferred to v1.1 with a future <code>inflation_rate_cpi</code>{" "}
          fact-key extension; for v1, only CPIH ships.
        </p>
        </Disclosure>

        <Disclosure summary={<h3 id="example-sa-unemployment">
          Worked example 5 — South Africa unemployment, PDF-extraction NSO
        </h3>}>
        <p>
          <strong>Pattern.</strong> Novel ingest pattern — PDF
          extraction via the Anthropic SDK&rsquo;s native PDF support.
          Stats SA has no API; its data ships as monthly and
          quarterly PDF releases at stable URLs. The methodology is
          &ldquo;scrape with a deterministic LLM call, not a
          regex.&rdquo;
        </p>
        <p>
          <strong>Frozen example rows.</strong> Stats SA reports 31.4% (Q4
          2025, with <code>as_of=2025-12-31</code>) from the LU1 row
          of Quarterly Labour Force Survey Table A. The World Bank
          reports 32.39% (2025). ILO ILOSTAT reports 32.59% (2027,
          tagged as an ILOEST nowcast projection — excluded from the
          candidate pool). The IMF reports 31.9% (2031, projected).
          The CIA reports 33.2% (2024, frozen). Wikidata holds an
          older 27.2% (2018) claim.
        </p>
        <p>
          <strong>Resolver outcome.</strong> Stats SA&rsquo;s 31.4%
          (Q4 2025) wins canonical with{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>.
        </p>
        <p>
          <strong>Story.</strong> Stats SA publishes the Quarterly
          Labour Force Survey (P0211) as a 5 MB PDF at a stable URL
          pattern. The R.19 sync uses a Claude Haiku call with{" "}
          <code>temperature: 0</code> to extract Table A&rsquo;s LU1
          row deterministically, with the prompt structured as a
          tool-use call so the output JSON is shape-stable. There is
          no <code>pdftotext</code> binary available in the
          deployment runtime, no <code>pdf-parse</code> dependency
          added, and no fragile regex against template-rejigs at the
          publisher. The cost is roughly $0.01 per quarterly sync.
          The same pattern applies to inflation (P0141) and quarterly
          GDP growth (P0441). The pattern is reusable for any future
          NSO whose primary release surface is PDF rather than a
          machine-readable API.
        </p>
        </Disclosure>

        <Disclosure summary={<h3 id="example-imf-projection">
          Worked example 6 — IMF projection vs measurement
        </h3>}>
        <p>
          <strong>Pattern.</strong> The <code>value_type</code>{" "}
          partition. IMF WEO ships forward projections through the
          current year + 5 years. The resolver requires the
          canonical pick to be a measurement whenever any measurement
          exists for the same (jurisdiction, fact-key) pair.
          Projections only win canonical when no measurement exists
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
          <strong>Resolver outcome.</strong> Two partitions decide this
          fact. First, the IMF&rsquo;s 50.4 M (2031 projection) is
          excluded from the candidate pool by the
          measurement-vs-projection partition; it surfaces in the
          alternates panel labelled <em>(projected)</em>. Second, among
          the surviving measurements the CIA&rsquo;s{" "}
          <code>(2025 est.)</code> nowcast is aged to its 2024
          measurement vintage, so it no longer outranks the UN WPP 2024
          reading it was derived from. UN WPP&rsquo;s 45,696,160 (2024)
          wins canonical with{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code> (the
          World Bank republishes the identical value); the CIA reading
          moves to the alternates panel with its published{" "}
          <code>(2025 est.)</code> stamp intact.
        </p>
        <p>
          <strong>Story.</strong> An explicit <code>value_type</code>{" "}
          enum on <code>country_facts</code> (<code>measured</code> |{" "}
          <code>projected</code>) prevents a future-dated forecast from
          outranking a current measurement. IMF sync classifies rows with a
          year-based discriminator:{" "}
          <code>fact_year &gt; current_year → projected</code>. The
          resolver&rsquo;s candidate pool filters to{" "}
          <code>value_type=&apos;measured&apos;</code> first; IMF
          projections appear in the alternates panel with a
          projection flag. The underlying methodology is documented further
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
          <code>civicaRole=&apos;canonical&apos;</code> for Brazil.
          The CIA reports 221,359,387 (2025, frozen). The World Bank
          reports 211,998,573 (2024). UN WPP reports 211,998,573
          (2024, bit-exact match — World Bank republishes UN). The
          IMF reports 216,988,990 (2031, projected). Wikidata holds
          an older 203,062,512 (2022) claim.
        </p>
        <p>
          <strong>Resolver outcome.</strong> IBGE&rsquo;s 213.4 M
          (2025) wins canonical with{" "}
          <code>decisionReason=&apos;fresher_winner&apos;</code>. The
          CIA&rsquo;s 221.4 M (2025) is the second-place alternate.
        </p>
        <p>
          <strong>Story.</strong> Brazil is the showcase reconciliation
          case: the same fact has six values from five publishers,
          all at different vintages and using slightly different
          methodology. IBGE wins canonical because it is the freshest
          measurement from the country&rsquo;s own statistical office.
          The CIA&rsquo;s 221.4 M (2025) is a CIA Factbook 2025
          projection that diverges from IBGE&rsquo;s 213.4 M actual
          estimate by about 3.7%, reflecting different underlying
          demographic models. UN/WB&rsquo;s 211.99 M (2024) is one
          year older. The IMF&rsquo;s 216.99 M (2031) is a forecast.
          The alternates panel shows all six rows labelled by
          methodology, vintage, and source role.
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
          demotes only the <em>losing</em> row, leaving every other
          source active in the alternates panel.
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
          <strong>Resolver outcome.</strong> With the CIA outlier out of
          the candidate pool, the resolver picks canonical over the
          survivors: UN WPP and the World Bank both report 37,548 (2024,
          the reviewer&rsquo;s value), so the incumbent UN WPP
          measurement holds via{" "}
          <code>decisionReason=&apos;incumbent_held&apos;</code> and the
          fact is no longer flagged <code>(disputed)</code>. The
          CIA&rsquo;s 82,011 stays demoted — recorded for the
          provenance trail, but excluded from the pick; the IMF
          projection and the older Wikidata claim remain visible as
          alternates. The disputes log is at{" "}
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
          The resolver requires the canonical pick to be a
          measurement whenever any measurement exists for the same
          (jurisdiction, fact-key) pair, by tagging every row with an
          explicit <code>value_type</code> enum (<code>measured</code>{" "}
          | <code>projected</code>) and partitioning the candidate
          pool to <code>measured</code> first. Projections only win
          canonical as a fallback (the IMF&rsquo;s{" "}
          <code>fiscal_balance_pct_gdp</code> for countries with no
          alternate publisher is the canonical singleton case). The
          methodology is documented in detail in the internal
          forecast-vs-measurement resolution document; the
          implementation pins the year-based discriminator
          (<code>fact_year &gt; current_year → projected</code>) at
          sync time per publisher.
        </p>
        <p>
          Because of this partition, the alternates panel always
          shows the IMF projection alongside the canonical
          measurement, labelled with a projection flag. Worked
          Example 6 above (Argentina population) is the canonical
          illustration.
        </p>
      </section>

      <section className="editorial-section" id="cia-vintage">
        <h2>CIA vintage stamps</h2>
        <p>
          A CIA World Factbook entry carries a prose-derived vintage
          stamp such as <code>(2025 est.)</code>. For most fact-keys that
          stamp is the year of the underlying measurement, and the
          resolver treats it as the row&rsquo;s freshness. Five
          demographic fact-keys are the documented exception:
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
          date — so the CIA nowcast would win the freshness-driven
          canonical pick over the measurement it was derived from. To
          keep the canonical value the real measurement, Civica records a
          derived measurement year in a dedicated{" "}
          <code>data_vintage_year</code> field for exactly those five
          demographic fact-keys, set to one year before CIA&rsquo;s prose
          stamp — but only where that stamp carries the{" "}
          <code>(YYYY est.)</code> estimate qualifier. A bare{" "}
          <code>(YYYY)</code> reading is a real measurement in that year,
          not a nowcast off prior-year data — a small-territory census such
          as the Falkland Islands, Norfolk Island, or Vatican City — and
          keeps its stamp unchanged. The resolver&rsquo;s freshness
          comparator reads <code>data_vintage_year</code> when present and
          otherwise falls back to the publisher&rsquo;s{" "}
          <code>as_of</code> / <code>fact_year</code> stamp.
        </p>
        <p>
          CIA&rsquo;s original stamp is never overwritten. The Factbook
          row keeps its published <code>fact_year</code> and{" "}
          <code>as_of</code> exactly as issued; the measurement year lives
          alongside it in <code>data_vintage_year</code>, and the
          alternates panel still shows the CIA reading with its own label.
          Every other CIA fact-key — and any of the five with no year
          stamp to derive from — leaves <code>data_vintage_year</code>{" "}
          empty and keeps CIA&rsquo;s stamp as its freshness, with this
          caveat. The correction is a statement about data vintage, not a
          judgement about CIA&rsquo;s reliability: the Factbook is a
          high-quality reference, and this simply records the republication
          posture its own documentation describes.
        </p>
        <p>
          The practical effect is concentrated in the demographic stack.
          For the United States, for instance, population and median age
          resolve to the US Census Bureau&rsquo;s current measurement
          rather than CIA&rsquo;s later projection of it; for countries
          without a national statistical office in this layer, the same
          five keys resolve to the UN or World Bank measurement CIA
          nowcasts from. Worked Example 7 above (Brazil population) shows
          the freshness-driven pick with an NSO in play.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="multi-canonical">
        <h2>Multi-canonical with scope predicate</h2>
        <p>
          Sometimes two or three publishers are designated canonical
          for the same fact-key at different documented scopes. Eurostat is
          canonical for EU-27 + EFTA-4
          jurisdictions on macroeconomic indicators; the IMF is
          canonical globally. ONS-UK is canonical for the United
          Kingdom; the World Bank is canonical globally. IBGE is
          canonical for Brazil; the IMF and World Bank stay canonical
          globally. Civica resolves this with a per-row{" "}
          <code>civicaRole</code> tag scoped by jurisdiction predicate,
          rather than forcing one publisher to alternate for the
          same fact-key.
        </p>
        <ReadOn subject="Multi-canonical with scope predicate">
        <p>
          The pattern matters because the alternates panel will
          sometimes show two or three rows tagged <em>canonical</em>,
          each labelled with its scope. A reader inspecting
          Germany&rsquo;s GDP growth sees Eurostat tagged canonical
          (EU+EFTA), the World Bank tagged canonical (global), and
          the IMF row tagged as a projection. None of this requires
          resolver schema changes — the resolver itself remains a
          freshness-driven engine; the editorial role tags are
          layered metadata that the alternates panel surfaces.
        </p>
        <p>
          The pattern was first surfaced by OECD&rsquo;s member-only
          scope on <code>public_debt_pct_gdp</code>, then formalised
          by the Eurostat resolution which named the
          &ldquo;multi-canonical with scope predicate&rdquo;
          primitive, then extended by NSO Wave 1 which applied the
          same pattern to country-singleton scopes. Worked Example 4
          (UK inflation) above is the canonical illustration.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="two-fact-keys">
        <h2>Two-fact-key splits</h2>
        <p>
          A different methodology question arises when two publishers
          measure <em>different things</em> under similar names. When
          this happens, Civica declares two distinct fact-keys rather
          than forcing one to alternate.
        </p>
        <ReadOn subject="Two-fact-key splits">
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
          applies harmonised international accounting. Keeping them as sibling
          fact keys avoids mixing incommensurable series and shows both on the
          United Kingdom page.
        </p>
        <p>
          The shape mirrors what reference institutions like Our
          World in Data already do: when two upstream publishers
          measure genuinely different things, surface both with
          honest labels.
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
          v0.3-beta onward, the cut contains every normalized candidate the
          resolver received, the source or observation hash, the producing
          adapter hash, the resolver-code hash, and an immutable pointer from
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
          {formatPublicDate(reconciliation.firstVintageCutDate, "long")}. It preserves canonical values, but predates complete candidate-set
          retention and is marked <code>canonical_only_legacy</code> in API and
          export metadata. It cannot support a full historical resolver replay.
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
            an open dispute. The fact continues to render its prior
            canonical value while the dispute is open.
          </li>
        </ul>
        <p>
          The source card gives the reason this value is shown, the records
          on one scale, and a line for every source row Civica holds for
          that fact: the one shown, the alternates, forecasts with a shape
          of their own, and rejected rows with the reason. Each publisher
          links to its reference, records that repeat one producer say so,
          and &ldquo;Every step&rdquo; lists the resolver&rsquo;s six steps,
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
        <h2>Editorial canonical vs displayed value</h2>
        <p>
          Sometimes the source Civica regards as the editorial
          authority for a fact is not the source whose number ends up
          on the country page. This is intentional. Civica separates
          two questions:
        </p>
        <ul>
          <li>
            <strong>Who measured this?</strong> The editorial
            canonical — the publisher Civica designates for the fact and
            documented scope. For health facts
            like life expectancy and infant mortality, that is the
            World Health Organization (WHO). For trade
            (merchandise), the World Trade Organization. For
            unemployment, the International Labour Organization. For
            literacy, UNESCO. For HDI, UNDP. Civica records this as a
            tag (<code>civicaRole: &ldquo;canonical&rdquo;</code>) on
            the source row.
          </li>
          <li>
            <strong>What&rsquo;s the most recent measurement?</strong>{" "}
            The displayed value — the freshest within-envelope row
            from any allow-listed source. The resolver picks this by
            date. The alternates panel surfaces the editorial
            canonical alongside, clearly labelled.
          </li>
        </ul>
        <ReadOn subject="Editorial canonical vs displayed value">
        <p>
          When the editorial canonical happens to also be the freshest
          source, both questions resolve to the same row and there is
          nothing to explain. But canonical publishers often release
          on slow cycles — the UN Population Division refreshes its
          World Population Prospects dataset every two years, and the
          WHO GHO ships life-expectancy on a similar slow cadence.
          While that cycle runs, fresher data from the CIA, the
          World Bank, or an NSO may sit on the same fact and win on
          freshness. The country page shows the freshest value; the
          alternates panel shows the editorial canonical alongside.
          Worked Example 2 above (United States life expectancy,
          where UN WPP&rsquo;s 77.05 (2024) wins display
          while WHO&rsquo;s 76.37 (2021) is editorially canonical) is
          the textbook case.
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
          UN is the editorial canonical for population because nearly
          every other source — including the World Bank — derives
          its number from UN WPP. IBGE wins on freshness in 2025
          because the country&rsquo;s own statistical office
          publishes ahead of UN&rsquo;s biennial revision. When UN
          ships the next WPP revision, the canonical pick will move
          back to UN automatically — no methodology change needed.
        </p>
        <p>
          This is not a contradiction. It is how Civica balances two
          honest answers to two different questions:{" "}
          <em>who measured this</em>, and{" "}
          <em>what&rsquo;s the most recent measurement</em>. A reader
          who sees an NSO value on the country page and a UN or WHO
          label on the alternates panel is seeing the system working
          as designed.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="canonical-flips">
        <h2>Canonical-flip handoffs and shared canonical publishers</h2>
        <p>
          Two refinements of the editorial-canonical convention are
          worth surfacing here so a reader who notices the unusual
          pattern in the alternates panel can understand why.
        </p>
        <ReadOn subject="Canonical-flip handoffs and shared canonical publishers">
        <p>
          <strong>Canonical-flip handoffs.</strong> When Civica adds
          a new sync orchestrator that ingests data directly from an
          upstream-of-record publisher, fact-keys previously sourced
          from a downstream republisher get their editorial role
          flipped — the upstream publisher becomes canonical, the
          republisher becomes alternate. The values do not change;
          only the citation label moves.
        </p>
        <p>
          The flagship example: in early 2026, Civica ingested mean
          and expected years of schooling from the UN Development
          Programme&rsquo;s Human Development Report. UNDP HDR was
          tagged canonical because it was the only Tier-1 source
          Civica ingested for those two indicators. The fact-key
          registry expansion later added a direct UNESCO Institute
          for Statistics sync for the same indicators. UNESCO is the
          upstream-of-record — UNDP republishes UNESCO&rsquo;s
          figures as inputs to the HDI composite. The editorial
          canonical flipped to UNESCO; UNDP rows in{" "}
          <code>country_facts</code> were re-written on the next
          idempotent sync with the alternate label. Same values, same
          citation count, more accurate attribution.
        </p>
        <p>
          <strong>Shared canonical publishers.</strong> A small number
          of fact-keys are computed by two independent Tier-1
          publishers using the same joint methodology. When this
          happens, both publishers ship as canonical — neither is the
          &ldquo;true&rdquo; upstream.
        </p>
        <p>
          The first such case landed at{" "}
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
          The resolver picks the fresher row within envelope; the
          alternates panel renders both as editorial canonical for
          their respective coverage scopes.
        </p>
        <p>
          A reader who sees two canonical labels next to one fact is
          looking at the second pattern. A reader who sees a UNESCO
          canonical label on a row that used to cite UNDP is looking
          at the first. These patterns are distinct from the
          multi-canonical-with-scope-predicate pattern documented
          above (where two publishers are canonical for the same
          fact-key in different scopes); here the two publishers are
          jointly methodologically responsible for the measurement
          itself.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="disputes">
        <h2>Disputes</h2>

        <p>
          A dispute row is opened automatically when a numeric
          disagreement exceeds the material-error guard, when a
          Group A or Group C silent-override would have been
          required, when a claim is rejected per the plausibility
          envelope, or when a Wikidata claim flips from
          non-deprecated to deprecated rank for an existing canonical
          value.
        </p>
        <LinkRows
          rows={[
            {
              href: "/country/methodology/reconciliation/disputes",
              title: "Browse the public disputes log",
              text: "Every open, resolved, and auto-resolved conflict the resolver flagged — with source attribution, outcomes, and the reviewer’s methodology rationale where one was recorded. Filter by status, kind, fact-key, and more.",
            },
          ]}
        />
        <ReadOn subject="Disputes">
        <p>
          The full dispute log is published as a public read-only
          surface at{" "}
          <Link href="/country/methodology/reconciliation/disputes">
            /country/methodology/reconciliation/disputes
          </Link>{" "}
          — every open dispute, every resolved dispute, the system
          actions taken on each, and the methodology rationale where
          one was recorded. Reviewer identity is redacted; submitter
          PII is stripped. The Marshall Islands population case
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
          . Each submission becomes a row in the operator queue.
        </p>
        <p>
          Operators review through an admin shell. They see both
          values, both citations, both measurement dates, a diff
          highlight, the resolver&rsquo;s proposed action and
          rationale, and three buttons: accept the proposal, override
          and pick a specific source, or hold for further
          investigation. Every action writes to an audit log with
          before-and-after JSON snapshots, the reviewer&rsquo;s
          identity, the action, and any notes.
        </p>
        <p>
          A daily auto-resolve cron at 02:30 UTC re-evaluates every
          open <code>material_error</code> dispute against the current
          resolver output. If the resolver no longer proposes the
          dispute because the governing threshold or underlying values
          no longer produce a conflict, the cron marks it{" "}
          <code>resolved_auto_stale</code> with an audit-log row. Group A,
          Group C, and plausibility-envelope disputes are{" "}
          <em>never</em> auto-resolved — identity and categorical
          conflicts always require human eyes.
        </p>
        </ReadOn>
        <p>
          Resolution targets — these are targets, not gates; the fact
          continues to render the prior canonical value while the
          dispute is open:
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
            Plausibility-envelope rejections (likely data corruption)
            —{" "}
            {disputeSla.group.plausibility === 1
              ? "1 day"
              : `${disputeSla.group.plausibility} days`}
            , since these are usually pipeline bugs rather than data
            questions.
          </li>
        </ul>
      </section>

      <section className="editorial-section" id="replication">
        <h2>Replication</h2>
        <p>
          The resolver is a pure function. Given a fixed snapshot of
          the inputs, it produces the same output every time. A third
          party can reproduce a complete-candidate vintage from its exported
          offline package without contacting a publisher or Civica&rsquo;s database.
        </p>
        <ReadOn subject="Replication">
        <p>The deterministic inputs are:</p>
        <ul>
          <li>
            The git-tagged schema (DDL for the country-facts and
            related tables).
          </li>
          <li>
            The source allowlist file at the same git tag —{" "}
            <code>src/lib/factbook/reconcile/source-allowlist.ts</code>.
            The allowlist is immutable per methodology version; the
            git history is its change log.
          </li>
          <li>
            The sync scripts that populate the source rows — for the
            CIA file, for Wikidata via the SPARQL query interface,
            for each multilateral agency adapter, and for each NSO
            adapter.
          </li>
          <li>
            The resolver itself, at the same git tag —{" "}
            <code>src/lib/factbook/reconcile/resolver.ts</code>.
          </li>
          <li>
            The vintage snapshot script and cron route that write the
            quarterly vintage rows.
          </li>
          <li>
            The candidate snapshot. Each normalized resolver input carries an
            exact content hash and adapter version. Where the adapter retained
            an upstream payload hash, the candidate points to it; older rows
            without one use a clearly typed normalized-observation hash rather
            than claiming a raw payload archive exists.
          </li>
        </ul>
        <p>
          Crucially, the resolver does not call a language model.
          Fact reconciliation is rule-based — that is the entire
          point of the design. A language model can summarise a
          dispute for an operator, and a deterministic LLM call is
          used at sync time for the Stats SA PDF-extraction case
          (Worked Example 5 above), but the canonical resolver output
          is deterministic boolean and numeric logic only.
        </p>
        <p>
          The repository command <code>npm run replay:reconciliation-release</code>{" "}
          exports a complete-candidate cut and replays its winners from the
          compressed local package with network access disabled. The Q1
          canonical-only cut remains stable for value citation, but its missing
          historical alternates cannot be reconstructed honestly and are not
          presented as replayable.
        </p>
        </ReadOn>
      </section>

      <section className="editorial-section" id="version-policy">
        <h2>Version policy and the perpetual-beta posture</h2>
      <Notice tone="warning">
        <strong>Methodology in perpetual beta.</strong> Civica is a
        research lab. Methodology decisions ship as version bumps
        (<code>{reconciliation.version}</code> → next-revision → ...)
        rather than as a graduation event. Each quarterly vintage
        embeds the methodology version that produced it, so a
        citation pinned to{" "}
        <code>
          Civica Atlas Reconciled {reconciliation.firstVintageVersion} — vintage{" "}
          {reconciliation.firstVintage}
        </code>{" "}
        is stable: the underlying rules are tied to the label.
      </Notice>
        <p>
          Civica maintains versioned working records for load-bearing
          methodology calls, including peer grouping, the
          forecast-vs-measurement partition, the
          trade-aggregate two-fact-key split, the canonical-pick
          material-error thresholds, and the vintage cadence framework. These records improve internal
          auditability but have not all been published or independently reviewed.
        </p>
        <p>
          The methodology version stamp stays in beta indefinitely.
          Version bumps (<code>{reconciliation.version}</code> →
          successor revisions) signal a methodology refinement; they
          do not signal a graduation event. Civica&rsquo;s posture is
          that the reconciliation rules will continue to refine as new
          publishers ship, new fact-keys are added, and external
          reviewers contribute feedback. There is no calendar gate at
          which the methodology stops being beta.
        </p>
        <ReadOn subject="Version policy and the perpetual-beta posture">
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
          External review is an explicit project goal, not a
          hypothetical. The {""}
          <Link href="/contact">contact form</Link> is the route in
          for reviewers — data-quality specialists, statistical
          agency staff, computational journalists, comparative
          politics scholars. The methodology version will bump when
          reviewer feedback is incorporated; the audit trail in the
          resolution document corpus tracks the reasoning.
        </p>
        <p>
          The methodology resolution corpus is currently held as
          working documents, available to academic reviewers on
          request. Public publication of a curated subset is on the
          v1.x roadmap. The {""}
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
          (The earlier canonical-only cut is{" "}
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
