import Link from "next/link";
import { FactbookLegislatureChart } from "@/components/factbook/FactbookLegislatureChart";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { Banner } from "@/components/editorial/Banner";
import { Button } from "@/components/editorial/Button";
import { Pill } from "@/components/editorial/Pill";
import { StatusDot } from "@/components/editorial/StatusDot";
import { Tooltip, InfoTip } from "@/components/editorial/Tooltip";
import { ScorePosition } from "@/components/editorial/ScorePosition";
import { SourceDot, SourceDotLegend } from "@/components/SourceDot";
import { TableScroll } from "@/components/editorial/TableScroll";
import { ValueOriginNote } from "@/components/provenance/ValueOriginNote";
import { shapeFreedomHouseScoreRow } from "@/lib/ci/publisher-scores";
import { DataValueState } from "@/components/DataValueState";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { PageHeader } from "@/components/PageHeader";
import { Plate } from "@/components/Plate";
import { SectionNav } from "@/components/SectionNav";
import { SegmentedControlDemo } from "./SegmentedControlDemo";
import { IndicatorTrendChartDemo } from "./IndicatorTrendChartDemo";
import { IdeologyCompassDemo } from "./IdeologyCompassDemo";
import { Foundations } from "./Foundations";
import { CountryDirectory } from "@/components/country/CountryDirectory";
import { SearchField } from "@/components/editorial/SearchField";
import { SourceText } from "@/components/editorial/SourceText";
import { FieldLabel } from "@/components/editorial/FieldLabel";
import { FilterChip } from "@/components/editorial/FilterChip";
import "@/app/styles/routes/design-system.css";
import "@/app/styles/routes/factbook.css";
import "@/components/factbook/legislature.css";

const STACKING_LAYERS = [
  { token: "--z-base", purpose: "Document content and local artwork" },
  { token: "--z-rule", purpose: "Local rules and anchored controls" },
  { token: "--z-sticky", purpose: "Persistent headers and sticky rails" },
  { token: "--z-popover", purpose: "Menus, selects, and transient drawers" },
  { token: "--z-tooltip", purpose: "Focused or pointer-following detail" },
  { token: "--z-overlay-backdrop", purpose: "Non-modal overlay backdrops" },
  { token: "--z-overlay", purpose: "Non-modal overlay panels" },
  { token: "--z-modal-backdrop", purpose: "Modal backdrops" },
  { token: "--z-modal", purpose: "Modal dialogs and lightboxes" },
  { token: "--z-toast", purpose: "System-wide transient notices" },
] as const;


const SAMPLE_CHAMBER = {
  id: "sample-lower",
  slot: "lower" as const,
  name: "Sample Country · National Assembly",
  total: 150,
  withheldReason: null,
  governingPartyIds: [],
  source: null,
  parties: [
    {
      id: "civic-alliance",
      name: "Civic Alliance",
      seats: 46,
      color: "var(--party-1)",
    },
    {
      id: "national-union",
      name: "National Union",
      seats: 38,
      color: "var(--party-2)",
    },
    {
      id: "green-list",
      name: "Green List",
      seats: 25,
      color: "var(--party-3)",
    },
    {
      id: "liberal-forum",
      name: "Liberal Forum",
      seats: 22,
      color: "var(--party-4)",
    },
    {
      id: "independents",
      name: "Independents",
      // 46+38+25+22+15 = 146 of 150: the four remaining seats demonstrate the
      // unattributed ("No party reported") seat state.
      seats: 15,
      color: "var(--party-5)",
    },
  ],
};


const SECTIONS = [
  { id: "colour", label: "Colour" },
  { id: "type", label: "Type" },
  { id: "space", label: "Space" },
  { id: "motion", label: "Motion" },
  { id: "headings", label: "Page headings" },
  { id: "components", label: "Components" },
  { id: "layers", label: "Layer order" },
  { id: "words", label: "Words" },
] as const;

export default function DesignSystemPage() {
  return (
    <div className="ds-page">
      <PageHeader
        display
        title="Design system"
        titleId="design-system-title"
        description={
          <>
            Everything a Civica page is made of, shown with the parts the site
            itself uses. A page that needs something else gets it added here
            first. The rules are in{" "}
            <Link href="https://github.com/fbalino/civica/blob/main/DESIGN.md">DESIGN.md</Link>;
            every chart is in the <Link href="/design-system/charts">chart kit</Link>.
          </>
        }
      />
      <SectionNav items={SECTIONS} />

      <div className="page">
        <Foundations />

        <section className="ds-section" id="headings">
          <h2>Page headings</h2>
          <p className="ds-note">
            <code>&lt;PageHeader&gt;</code> opens every page: a title, and beside
            it a sentence or a plate. Nothing goes above the title but the
            breadcrumbs, and nothing goes behind it. <code>display</code> is for
            a title of one or two words. Search and filters go in as children.
          </p>
          <div className="ds-frame">
            <PageHeader
              titleAs="p"
              titleId="ds-header-plain"
              breadcrumbs={[{ label: "Methodology", href: "/methodology" }, { label: "Source coverage" }]}
              title="A title that says what the page holds"
              description="One or two sentences on what is here and where it comes from."
            >
              <CountrySearchCombobox countries={[]} placeholder="Find a country" ariaLabel="Demonstration search" />
            </PageHeader>
          </div>
          <h3 className="ds-sub">Plate</h3>
          <p className="ds-note">
            Art appears framed and captioned, never behind words. The caption
            always says that it is AI-assisted and links to the imagery policy.
          </p>
          <div className="ds-plate">
            <Plate
              src="/hero-art/pages/home-governance-evidence.webp"
              darkSrc="/hero-art/pages/home-governance-evidence-dark.webp"
              caption="A reading room with an armillary sphere and open atlases"
            />
          </div>
        </section>

        <section className="ds-section" id="components">
          <h2>Components</h2>
          <div className="ds-comp-grid">
            <div className="ds-comp ds-comp--wide">
              <h4>Buttons</h4>
              <div className="ds-row">
                <button type="button" className="btn btn--primary">
                  <span>Primary Button</span>
                  <span className="btn__arrow" aria-hidden="true">
                    &rarr;
                  </span>
                </button>
                <button type="button" className="btn btn--secondary">
                  Secondary Button
                </button>
                <button type="button" className="btn btn--tertiary">
                  Tertiary
                </button>
                <button type="button" className="btn btn--text">
                  <span>Text link</span>
                  <span className="btn__arrow" aria-hidden="true">
                    &rarr;
                  </span>
                </button>
              </div>
              <div className="ds-row" style={{ marginTop: "var(--s-3)" }}>
                <button type="button" className="btn btn--primary btn--sm">
                  Small
                </button>
                <button type="button" className="btn btn--primary">
                  Default
                </button>
                <button type="button" className="btn btn--primary btn--lg">
                  Large
                </button>
                <button type="button" className="btn btn--secondary" disabled>
                  Disabled
                </button>
                <button type="button" className="btn btn--primary is-loading">
                  <span>Loading</span>
                  <span className="btn__spinner" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="ds-comp">
              <h4>Loading placeholder</h4>
              <p className="ds-component-note">
                Stands in for content that a control on the page has just
                requested. Never the first view of a page: its server HTML is
                complete.
              </p>
              <div className="skeleton ds-skeleton" aria-hidden="true" />
            </div>
            <div className="ds-comp">
              <h4>Chips</h4>
              <div className="ds-row">
                <Pill>Neutral</Pill>
                <Pill variant="sage">High income</Pill>
                <Pill variant="sand">Beta</Pill>
                <Pill variant="rose">Fragile</Pill>
                <Pill variant="blue">EU Member</Pill>
                <Pill variant="accent">Accent</Pill>
              </div>
              <div className="ds-row">
                <Pill size="md">Neutral md</Pill>
                <Pill size="md" variant="sage">High income</Pill>
                <Pill size="md" variant="accent">Accent md</Pill>
              </div>
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Data availability states</h4>
              <div className="ds-row">
                <DataValueState status="observed">42</DataValueState>
                <DataValueState
                  status="missing"
                  reason="Expected import row is absent."
                />
                <DataValueState
                  status="unknown"
                  reason="Publisher reports unknown."
                />
                <DataValueState
                  status="not_applicable"
                  reason="Indicator does not apply."
                />
                <DataValueState
                  status="not_observed"
                  reason="No observation for this period."
                />
                <DataValueState status="disputed" reason="Sources conflict.">
                  42
                </DataValueState>
                <DataValueState
                  status="withheld"
                  reason="Release rights are restricted."
                />
              </div>
            </div>

            <div className="ds-comp">
              <h4>Filter chips</h4>
              <div className="ds-row">
                <FilterChip active href="/design-system">All</FilterChip>
                <FilterChip active={false} href="/design-system">Europe</FilterChip>
                <FilterChip active={false} href="/design-system">Parliamentary</FilterChip>
                <FilterChip active={false} href="/design-system">Monarchy</FilterChip>
              </div>
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Search field</h4>
              <CountrySearchCombobox
                countries={[]}
                placeholder="Search countries, regions, institutions…"
                ariaLabel="Search"
              />
              <SearchField
                label="Directory search demonstration"
                placeholder="Search a research directory…"
              />
            </div>

            <div className="ds-comp">
              <h4>Field label</h4>
              <FieldLabel htmlFor="ds-field-label" required>Name</FieldLabel>
              <SearchField
                id="ds-field-label"
                label="Name"
                placeholder="The label above names this field"
              />
            </div>

            <div className="ds-comp">
              <h4>Segmented control</h4>
              <SegmentedControlDemo />
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Tooltip + InfoTip</h4>
              <div
                className="ds-row"
                style={{
                  alignItems: "center",
                  fontSize: "var(--text-14)",
                  color: "var(--ink-2)",
                }}
              >
                <Tooltip content="Instant, inverted, portalled above the trigger — flips below when it would clip.">
                  <button type="button" className="btn btn--secondary">
                    Hover or focus me
                  </button>
                </Tooltip>
                <span>
                  Civica-derived estimate
                  <InfoTip content="Not a source figure — Civica computes this from the underlying data. Hover the trigger for the note." />
                </span>
              </div>
            </div>

            

            <div className="ds-comp">
              <h4>Source dot</h4>
              <div
                className="ds-row"
                style={{
                  fontSize: "var(--text-14)",
                  color: "var(--ink-2)",
                }}
              >
                <span>
                  Live{" "}
                  <SourceDot
                    source="wikidata"
                    retrievedAt="2026-06-01T12:34:56Z"
                    upstreamVintage="Wikidata revision at retrieval"
                  />
                </span>
                <span>
                  Frozen{" "}
                  <SourceDot
                    source="cia_factbook"
                    retrievedAt="2026-01-15"
                    upstreamVintage="CIA World Factbook 2026 archive"
                  />
                </span>
                <span>
                  Experimental{" "}
                  <SourceDot
                    source="wikidata"
                    retrievedAt={null}
                    state="experimental"
                    upstreamVintage={null}
                  />
                </span>
              </div>
              <p className="ds-component-note">
                Each table, section, or aside is one tab stop. Arrow keys, Home,
                and End move between its dots.
              </p>
            </div>

            <div className="ds-comp">
              <h4>Source dots with a shared legend</h4>
              <p className="ds-component-note">
                For long lists that repeat one disclosure: one{" "}
                <code>SourceDotLegend</code> describes it once and each dot
                references it, with the same tooltip and accessible name.
              </p>
              <SourceDotLegend
                scope="ds-demo"
                dots={[{ source: "world_bank", retrievedAt: "2026-06-01" }]}
              />
              <dl className="factbook-fact-list">
                {["Land", "Water"].map((label) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      Shared provenance
                      <SourceDot
                        source="world_bank"
                        retrievedAt="2026-06-01"
                        legendScope="ds-demo"
                      />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="ds-comp">
              <h4>Wide table</h4>
              <p className="ds-component-note">
                A table wider than its column takes focus and scrolls with the
                arrow keys. A table that fits adds no tab stop.
              </p>
              <TableScroll>
                <table className="editorial-data-table">
                  <thead>
                    <tr>
                      <th>Token</th>
                      <th>Role</th>
                      <th>Where it applies</th>
                      <th>Defined in</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>--bar</td>
                      <td>Height of the header and of the docked strip</td>
                      <td>Anchors and keyboard focus on every page</td>
                      <td>tokens.css</td>
                    </tr>
                  </tbody>
                </table>
              </TableScroll>
            </div>

            <div className="ds-comp ds-comp--wide" id="value-origin-note">
              <h4>Value origin note</h4>
              <p className="ds-component-note">
                How a displayed value relates to the publisher named beside it
                (<code>publisher-attribution/v1</code>). A Civica calculation
                gets the &ldquo;Civica calculation&rdquo; chip and its formula; a
                category produced by the publisher&apos;s own published rule
                gets the rule note; the publisher&apos;s own figure (0.769
                below) gets nothing.
              </p>
              <div
                className="ds-row"
                style={{
                  alignItems: "center",
                  fontSize: "var(--text-14)",
                  color: "var(--ink-2)",
                }}
              >
                <span>
                  92 / 100
                  <ValueOriginNote
                    origin={{
                      kind: "civica_calculation",
                      transformationId: "conditions-hdi-fixed-bound/v2",
                    }}
                  />
                </span>
                <span>
                  {shapeFreedomHouseScoreRow(2).scoreFormatted}
                  <ValueOriginNote origin={shapeFreedomHouseScoreRow(2).valueOrigin} />
                </span>
                <span>
                  0.769
                  <ValueOriginNote origin={{ kind: "publisher_published" }} />
                </span>
              </div>
            </div>

            <div className="ds-comp">
              <h4>StatusDot</h4>
              <div
                className="ds-row"
                style={{
                  fontSize: "var(--text-14)",
                  color: "var(--ink-2)",
                }}
              >
                <span>
                  <StatusDot state="active" /> Active
                </span>
                <span>
                  <StatusDot state="idle" /> Idle
                </span>
                <span>
                  <StatusDot state="warn" /> Warn
                </span>
                <span>
                  <StatusDot state="down" /> Down
                </span>
              </div>
            </div>

            

            <div className="ds-comp">
              <h4>Neutral research score</h4>
              <div className="ds-card">
                <div className="nm">Denmark</div>
                <div className="meta">Parliamentary · Europe · 5.9M</div>
                <div className="foot">
                  <span
                    style={{
                      fontSize: "var(--text-12)",
                      color: "var(--ink-3)",
                    }}
                  >
                    Civica Index, research beta
                  </span>
                  <span className="ds-score">71</span>
                </div>
                <ScorePosition
                  value={71}
                  lower={66}
                  upper={76}
                  label="Example Civica Index estimate"
                  compact
                />
              </div>
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Banners</h4>
              <div style={{ display: "grid", gap: "var(--s-2)" }}>
                <Banner variant="info">
                  Methodology in active development.
                </Banner>
                <Banner variant="success">
                  All sources synced this quarter.
                </Banner>
                <Banner variant="warn">
                  Pulse is experimental — check the last completed computation.
                </Banner>
                <Banner variant="danger">
                  This figure failed reconciliation.
                </Banner>
              </div>
            </div>

            <div className="ds-comp ds-comp--wide" id="analytics-consent">
              <h4>Analytics consent bar</h4>
              <p className="ds-component-note">
                The consent bar shown once to a reader who has not yet chosen
                whether to allow product analytics. It is bottom-fixed in
                production (<code>--z-toast</code>); the static example below
                shows the panel itself. Accept and decline carry equal weight,
                and nothing loads while it is open. Live component:{" "}
                <code>CookieConsentBanner</code>; reader control:{" "}
                <code>AnalyticsPreference</code> on <code>/privacy#analytics</code>.
              </p>
              <div className="cookie-consent__panel">
                <div className="cookie-consent__copy">
                  <p className="cookie-consent__title">
                    Help us see which parts of the atlas get used
                  </p>
                  <p className="cookie-consent__body">
                    With your permission, Civica measures which pages readers
                    open, so we know where to put the next round of work.
                  </p>
                </div>
                <div className="cookie-consent__actions">
                  <Button variant="primary" size="sm">
                    Allow
                  </Button>
                  <Button variant="secondary" size="sm">
                    Decline
                  </Button>
                </div>
              </div>
            </div>

            <div className="ds-comp ds-comp--wide" id="atlas-data-states">
              <h4>Atlas reader data states</h4>
              <p className="ds-component-note">
                A fulfilled empty result, an unavailable query, partial data,
                freshness, disputes, and missing provenance each keep their own
                reader meaning. These examples reuse the canonical Banner,
                DataValueState, and SourceDot primitives.
              </p>
              <div style={{ display: "grid", gap: "var(--s-2)" }}>
                <div data-atlas-surface-state="loading" aria-busy="true">
                  <Banner variant="info">
                    Loading current source records…
                  </Banner>
                </div>
                <div data-atlas-surface-state="empty">
                  <Banner variant="info">
                    No source-backed records are currently compiled. This is a
                    coverage state, not a claim that the underlying institution
                    or activity does not exist.
                  </Banner>
                </div>
                <div data-atlas-surface-state="error">
                  <Banner variant="warn">
                    Source records are temporarily unavailable. Civica keeps
                    the module visible rather than presenting an outage as an
                    empty result.
                  </Banner>
                </div>
                <div data-atlas-surface-state="partial">
                  <Banner variant="warn">
                    Some source records are available; the unavailable input is
                    identified rather than omitted from the interpretation.
                  </Banner>
                </div>
                <div data-atlas-surface-state="stale">
                  <Banner variant="info">
                    Frozen source vintage <SourceDot source="cia_factbook" retrievedAt="2026-01-23" />
                  </Banner>
                </div>
                <div data-atlas-surface-state="disputed">
                  <Banner variant="warn">
                    Reported value <DataValueState status="disputed" reason="Source records conflict." />
                  </Banner>
                </div>
                <div data-atlas-surface-state="no-source">
                  <Banner variant="warn">
                    Provenance <DataValueState status="unknown" reason="No usable source metadata is available." />
                  </Banner>
                </div>
              </div>
            </div>

            

            

            <div className="ds-comp ds-comp--wide">
              <h4>Section header</h4>
              <SectionHeader
                title="Readable structure."
                dek="The same SectionHeader primitive used across reader and methodology pages."
              />
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Country directory</h4>
              <p
                style={{
                  margin: "0 0 var(--s-3)",
                  fontSize: "var(--text-13)",
                  color: "var(--ink-3)",
                  maxWidth: "48ch",
                }}
              >
                Shared A&ndash;Z country directory used by the country catalog
                and Governance Evidence. Callers provide the destination; the
                grouping, flags, region signals, and responsive columns remain
                identical.
              </p>
              <CountryDirectory
                hrefPrefix="/country"
                countries={[
                  {
                    slug: "andorra",
                    name: "Andorra",
                    iso2: "AD",
                    continent: "Europe",
                  },
                  {
                    slug: "barbados",
                    name: "Barbados",
                    iso2: "BB",
                    continent: "North America",
                  },
                  {
                    slug: "denmark",
                    name: "Denmark",
                    iso2: "DK",
                    continent: "Europe",
                  },
                  {
                    slug: "guyana",
                    name: "Guyana",
                    iso2: "GY",
                    continent: "South America",
                  },
                  {
                    slug: "japan",
                    name: "Japan",
                    iso2: "JP",
                    continent: "Asia",
                  },
                  {
                    slug: "holy-see-vatican-city",
                    name: "Vatican City",
                    iso2: "VA",
                    continent: "Europe",
                  },
                ]}
              />
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Hemicycle (canonical FactbookLegislatureChart)</h4>
              <p className="ds-component-note">
                Seats the composition source does not assign to a party are
                drawn as open neutral seats and counted in a &ldquo;No party
                reported&rdquo; key under the chamber. They never take a party
                colour and are not dimmed with the party rows. A party with no
                recorded colour takes the next free party slot
                (<code>--party-1</code> to <code>--party-8</code>). When the stored rows cannot
                be the current members, every seat stays neutral and the reason
                is printed instead of a party list. This sample reports 146
                party seats in a 150-seat chamber.
              </p>
              <FactbookLegislatureChart
                chamber={SAMPLE_CHAMBER}
                houseLabel="Lower house"
                countryName="Sample Country"
              />
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Long-run indicator trend (IndicatorTrendChart)</h4>
              <IndicatorTrendChartDemo />
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Ideology compass (IdeologyCompass)</h4>
              <IdeologyCompassDemo />
            </div>
          </div>
        </section>

        <section className="ds-section" id="layers">
          <h2>Layer order</h2>
          <p className="ds-note">
            A lower layer cannot cover a higher one. Every surface that floats
            over the page uses this scale.
          </p>
          <ol className="ds-layer-scale" aria-label="Document layer order">
            {STACKING_LAYERS.map((layer) => (
              <li key={layer.token} className="ds-layer-row">
                <code>{layer.token}</code>
                <span>{layer.purpose}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="ds-section" id="words">
          <h2>Words</h2>
          <p className="ds-note">
            Write like a journalist who knows the subject: factual, short, and
            without adjectives that carry no fact. &ldquo;France is a
            semi-presidential republic. The president and the prime minister
            share executive power.&rdquo;
          </p>
          <div className="ds-comp ds-comp--wide">
            <h4>Source-form text and bidirectional stress fixture</h4>
            <p>
              The interface is English. Recorded source text keeps its language
              and automatic direction; the adjacent label states what is known
              without implying a Civica translation.
            </p>
            <div className="ds-row">
              <SourceText
                languageTag="ar"
                label="Official source form · Arabic · not translated"
              >
                الجمهورية التونسية
              </SourceText>
              <SourceText
                languageTag="he"
                label="Official source form · Hebrew · not translated"
              >
                מדינת ישראל
              </SourceText>
              <SourceText
                languageTag="ja"
                label="Official source form · Japanese · not translated"
              >
                日本国
              </SourceText>
              <SourceText
                languageTag="es-UY"
                label="Official source form · Spanish · not translated"
              >
                República Oriental del Uruguay — denominación oficial
                conservada exactamente como fue publicada por la fuente
              </SourceText>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
