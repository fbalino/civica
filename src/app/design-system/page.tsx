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
import { PageHero } from "@/components/PageHero";
import { SegmentedControlDemo } from "./SegmentedControlDemo";
import { IndicatorTrendChartDemo } from "./IndicatorTrendChartDemo";
import { IdeologyCompassDemo } from "./IdeologyCompassDemo";
import { ExploreMenuDemo } from "./ExploreMenuDemo";
import { CountryDirectory } from "@/components/country/CountryDirectory";
import { MobileNav } from "@/components/MobileNav";
import { SearchField } from "@/components/editorial/SearchField";
import { SourceText } from "@/components/editorial/SourceText";
import { FieldLabel } from "@/components/editorial/FieldLabel";
import { FilterChip } from "@/components/editorial/FilterChip";
import "@/app/styles/routes/design-system.css";
import "@/app/styles/routes/factbook.css";
import "@/components/factbook/legislature.css";

type DesignTokenGroup = {
  id: string;
  title: string;
  tokens: Array<{ cssVar: string; defaultValue?: string }>;
};

const tokenGroup = (
  id: string,
  title: string,
  cssVars: string[],
  defaults: Record<string, string> = {},
): DesignTokenGroup => ({
  id,
  title,
  tokens: cssVars.map((cssVar) => ({ cssVar, defaultValue: defaults[cssVar] })),
});

// Read-only catalog for the canonical design-system page. The former local
// token editor and its mutable registry have been removed; these entries only
// identify the live CSS variables demonstrated below.
const DESIGN_TOKEN_GROUPS: DesignTokenGroup[] = [
  tokenGroup("surface", "Surfaces", [
    "--color-surface-primary",
    "--color-surface-secondary",
    "--color-surface-tertiary",
    "--color-surface-hover",
  ]),
  tokenGroup("text", "Text", [
    "--color-text-primary",
    "--color-text-body",
    "--color-text-secondary",
    "--color-text-tertiary",
    "--color-text-muted",
    "--color-text-faint",
  ]),
  tokenGroup("border", "Borders", [
    "--color-border-default",
    "--color-border-subtle",
    "--color-border-hover",
    "--color-border-strong",
  ]),
  tokenGroup("accent", "Accent", ["--color-accent"]),
  tokenGroup("signal", "Signal colors", [
    "--color-status-success",
    "--color-status-warning",
    "--color-status-danger",
    "--color-status-info",
  ]),
  tokenGroup("indicator-ramp", "Indicator ramp (choropleth)", [
    "--ramp-indicator-1",
    "--ramp-indicator-2",
    "--ramp-indicator-3",
    "--ramp-indicator-4",
    "--ramp-indicator-5",
    "--ramp-no-data",
  ]),
  tokenGroup("gov", "Government type palette", [
    "--gov-parl",
    "--gov-pres",
    "--gov-semi",
    "--gov-mon",
    "--gov-abs",
    "--gov-theo",
    "--gov-one",
    "--gov-mil",
    "--gov-other",
  ]),
  tokenGroup("branch", "Government branch palette", [
    "--color-branch-executive",
    "--color-branch-legislative",
    "--color-branch-judicial",
  ]),
  tokenGroup("peer", "Peer-grouping lenses", [
    "--peer-region-eap",
    "--peer-region-eca",
    "--peer-region-lac",
    "--peer-region-mena",
    "--peer-region-na",
    "--peer-region-sa",
    "--peer-region-ssa",
    "--peer-income-low",
    "--peer-income-lower-mid",
    "--peer-income-upper-mid",
    "--peer-income-high",
  ]),
  tokenGroup("legislature", "Legislature seats", [
    "--color-seat-unattributed",
    "--color-seat-unattributed-ring",
    "--party-unassigned-1",
    "--party-unassigned-2",
    "--party-unassigned-3",
    "--party-unassigned-4",
    "--party-unassigned-5",
  ]),
  tokenGroup("source", "Source provenance", [
    "--color-source-live",
    "--color-source-frozen",
  ]),
  tokenGroup("spacing", "Spacing", [
    "--space-1",
    "--space-2",
    "--space-3",
    "--space-4",
    "--space-5",
    "--space-6",
    "--space-7",
    "--space-8",
    "--space-9",
  ]),
  tokenGroup(
    "layout",
    "Layout widths",
    [
      "--width-page-reading",
      "--width-page-wide",
      "--width-page-standard",
      "--width-reference-content",
      "--width-reference-shell",
      "--width-document-rail",
      "--width-document-body",
      "--width-rail-compact",
      "--width-country-rail",
      "--width-country-context",
      "--width-constitution-outline",
      "--width-constitution-context",
      "--width-record-rail",
      "--width-record-body",
    ],
    {
      "--width-page-reading": "760px short-form reading",
      "--width-page-wide": "960px lists and changelogs",
      "--width-page-standard": "1200px standard page",
      "--width-reference-content": "1280px content",
      "--width-reference-shell": "1280px + two --space-6 gutters",
      "--width-document-rail": "220px section navigation",
      "--width-document-body": "800px methodology body",
      "--width-rail-compact": "200px compact rail",
      "--width-country-rail": "240px country navigation",
      "--width-country-context": "280px country context rail",
      "--width-constitution-outline": "180px document outline",
      "--width-constitution-context": "360px comparison context",
      "--width-record-rail": "200px Record metadata rail",
      "--width-record-body": "680px Record reading measure",
    },
  ),
  tokenGroup(
    "navigation-composition",
    "Navigation composition",
    [
      "--navigation-mobile-divider-mix",
      "--navigation-mobile-selection-mix",
      "--stroke-icon-light",
    ],
    {
      "--navigation-mobile-divider-mix": "Mobile register divider",
      "--navigation-mobile-selection-mix": "Mobile selected row",
      "--stroke-icon-light": "Quiet directional and close icons",
    },
  ),
  tokenGroup(
    "illustration-composition",
    "Illustration composition",
    [
      "--position-home-hero-art",
      "--position-country-hero-art",
      "--position-country-hero-art-mobile",
      "--position-page-hero-art",
    ],
    {
      "--position-home-hero-art": "Homepage hero crop",
      "--position-country-hero-art": "Country masthead crop",
      "--position-country-hero-art-mobile": "Country mobile masthead crop",
      "--position-page-hero-art": "Canonical page-hero crop",
    },
  ),
  tokenGroup("radii", "Radii", [
    "--radius-sm",
    "--radius-md",
    "--radius-lg",
    "--radius-xl",
    "--radius-2xl",
    "--radius-full",
    "--radius-control",
    "--radius-chip",
    "--radius-search",
  ]),
  tokenGroup("borders", "Borders", ["--border-hairline", "--border-hairline-retina"], {
    "--border-hairline": "1px",
    "--border-hairline-retina": "0.5px on >=2dppx displays",
  }),
  tokenGroup("shadows", "Shadows & elevation", [
    "--shadow-hard",
    "--shadow-hard-sm",
    "--shadow-hard-md",
    "--shadow-hard-lg",
    "--shadow-dark",
    "--elevation-raised-sm",
    "--elevation-raised",
    "--elevation-raised-hover",
    "--elevation-overlay",
  ]),
  tokenGroup(
    "motion",
    "Motion",
    [
      "--duration-micro",
      "--duration-quick",
      "--duration-fast",
      "--duration-medium",
      "--duration-slow",
      "--scale-press",
    ],
    {
      "--duration-micro": "100ms",
      "--duration-quick": "150ms",
      "--duration-fast": "200ms",
      "--duration-medium": "300ms",
      "--duration-slow": "450ms",
      "--scale-press": "0.97",
    },
  ),
];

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

const groupById = (id: string): DesignTokenGroup | undefined =>
  DESIGN_TOKEN_GROUPS.find((group) => group.id === id);

/** Color groups rendered as live swatch grids (in display order). */
const COLOR_GROUP_IDS = [
  "surface",
  "text",
  "border",
  "accent",
  "signal",
  "gov",
  "branch",
  "peer",
  "legislature",
  "source",
] as const;

const TYPE_SCALE = [
  {
    lab: "Display / H1",
    text: "Every government.",
    family: "var(--font-heading)",
    size: "var(--text-56)",
    weight: "var(--font-weight-light)",
    lh: "var(--leading-tight)",
    tr: "var(--tracking-tight)",
    spec: "Newsreader · Light · 56 token · 120% calibrated",
  },
  {
    lab: "H2",
    text: "How every country is governed.",
    family: "var(--font-heading)",
    size: "var(--text-40)",
    weight: "var(--font-weight-regular)",
    lh: "var(--leading-snug)",
    tr: "var(--tracking-tight)",
    spec: "Newsreader · Regular · 40 token · 120% calibrated",
  },
  {
    lab: "H3",
    text: "Parliament, live.",
    family: "var(--font-heading)",
    size: "var(--text-28)",
    weight: "var(--font-weight-regular)",
    lh: "var(--leading-none)",
    tr: "var(--tracking-snug)",
    spec: "Newsreader · Regular · 28 token · 120% calibrated",
  },
  {
    lab: "Lead / dek",
    text: "A semi-presidential republic in Western Europe.",
    family: "var(--font-heading)",
    size: "var(--text-22)",
    weight: "var(--font-weight-regular)",
    lh: "var(--leading-snug)",
    tr: "var(--tracking-normal)",
    spec: "Newsreader · Regular · 22 token · 120% calibrated",
  },
  {
    lab: "Body",
    text: "Hover any seat to meet the member. Compare two countries side by side.",
    family: "var(--font-body)",
    size: "var(--text-16)",
    weight: "var(--font-weight-regular)",
    lh: "var(--leading-normal)",
    tr: "var(--tracking-normal)",
    spec: "Archivo · Regular · 16 token · 106% calibrated",
  },
  {
    lab: "Caption",
    text: "577 seats · elected by a two-round system",
    family: "var(--font-body)",
    size: "var(--text-13)",
    weight: "var(--font-weight-regular)",
    lh: "var(--leading-normal)",
    tr: "var(--tracking-normal)",
    spec: "Archivo · Regular · 13 token · 106% calibrated",
  },
  {
    lab: "Label / eyebrow",
    text: "WELCOME · ATLAS",
    family: "var(--font-body)",
    size: "var(--text-12)",
    weight: "var(--font-weight-semibold)",
    lh: "var(--leading-snug)",
    tr: "var(--tracking-caps)",
    spec: "Archivo · Semibold · 12 token · caps",
    caps: true,
  },
  {
    lab: "Code",
    text: "var(--color-accent) · GET /api/v1/index",
    family: "var(--font-code)",
    size: "var(--text-12)",
    weight: "var(--font-weight-medium)",
    lh: "var(--leading-snug)",
    tr: "var(--tracking-normal)",
    spec: "ui-monospace · 12 · code only",
  },
];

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
      color: "var(--gov-parl)",
    },
    {
      id: "national-union",
      name: "National Union",
      seats: 38,
      color: "var(--gov-pres)",
    },
    {
      id: "green-list",
      name: "Green List",
      seats: 25,
      color: "var(--gov-theo)",
    },
    {
      id: "liberal-forum",
      name: "Liberal Forum",
      seats: 22,
      color: "var(--gov-semi)",
    },
    {
      id: "independents",
      name: "Independents",
      // 46+38+25+22+15 = 146 of 150: the four remaining seats demonstrate the
      // unattributed ("No party reported") seat state.
      seats: 15,
      color: "var(--color-text-muted)",
    },
  ],
};

function SwatchGrid({ group }: { group: DesignTokenGroup }) {
  return (
    <>
      <h3 className="ds-sub">{group.title}</h3>
      <div className="ds-swatches">
        {group.tokens.map((t) => (
          <div key={t.cssVar} className="ds-swatch">
            <div className="chip" style={{ background: `var(${t.cssVar})` }} />
            <div className="meta">
              <div className="var">{t.cssVar}</div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export default function DesignSystemPage() {
  const ramp = groupById("indicator-ramp");
  const spacing = groupById("spacing");
  const layout = groupById("layout");
  const radii = groupById("radii");
  const borders = groupById("borders");
  const shadows = groupById("shadows");
  const motion = groupById("motion");

  return (
    <div className="ds-page">
      <header className="ds-top">
        <span className="ds-brand">
          Civica Atlas<span className="d">.</span>
        </span>
        <span className="ds-eyebrow">Design System · v0.4 · December 2026</span>
        <span className="ds-grow" />
      </header>

      {/* Not a <main>: the root layout already provides the page's single
          main landmark (src/app/layout.tsx). */}
      <div className="ds-main">
        {/* Visually hidden — the visible "Civica Atlas." wordmark above is
            site chrome, not a page title, so this page had no accessible h1.
            Matches the <title>/metadata above without changing any pixel. */}
        <h1 className="sr-only">Design System</h1>
        <div className="ds-directive">
          <strong>This page is the canonical reference.</strong> Every swatch
          and component below renders live from the design tokens in{" "}
          <code>tokens.css</code> — change a token and it changes here and
          across the site. If a page doesn&rsquo;t look like an extension of
          this one, it&rsquo;s off-system. See{" "}
          <Link href="https://github.com/fbalino/civica/blob/main/DESIGN.md">
            DESIGN.md
          </Link>
          . No hardcoded colors, fonts, or sizes elsewhere. This page&rsquo;s
          accessible title also exercises the canonical <code>.sr-only</code>{" "}
          utility used for visually hidden labels and bot traps.
        </div>

        {/* 00 Foundation */}
        <section className="ds-section">
          <div className="ds-section-head">
            <span className="num">00 · Foundation</span>
            <h2>A fine-press almanac.</h2>
            <span className="dek">
              Warm ivory paper, ink-navy type, a terracotta accent, hairline
              rules, and antique engraved illustration. Dark mode is the same
              vocabulary at night.
            </span>
          </div>
          <p
            style={{
              fontFamily: "var(--font-body)",
              fontSize: "var(--text-16)",
              color: "var(--color-text-secondary)",
              maxWidth: "64ch",
              lineHeight: "var(--leading-normal)",
              margin: 0,
            }}
          >
            Civica Atlas is a provenance-first comparative reference to how
            every country is governed. The atlas is primary; original
            measurements remain secondary research experiments. The system is
            built on a warm paper field, navy ink, a single editorial accent,
            hairline rules, and provenance controls where the underlying
            renderer supports them. Color is reserved for meaning.
          </p>
        </section>

        {/* 01 Color */}
        <section className="ds-section">
          <div className="ds-section-head">
            <span className="num">01 · Color</span>
            <h2>Ivory, ink-navy, terracotta.</h2>
            <span className="dek">
              Every color token, live from both themes. Toggle the site theme to
              see dark.
            </span>
          </div>

          {COLOR_GROUP_IDS.map((id) => {
            const g = groupById(id);
            return g ? <SwatchGrid key={id} group={g} /> : null;
          })}

          {ramp ? (
            <>
              <h3 className="ds-sub">{ramp.title}</h3>
              <div className="ds-ramp">
                {ramp.tokens.map((t) => (
                  <Tooltip
                    key={t.cssVar}
                    className="ds-ramp-cell-tip"
                    content={t.cssVar}
                    ariaLabel={`Indicator ramp swatch ${t.cssVar}`}
                  >
                    <div
                      className="ds-ramp-cell"
                      style={{ background: `var(${t.cssVar})` }}
                    />
                  </Tooltip>
                ))}
              </div>
            </>
          ) : null}
        </section>

        {/* 02 Typography */}
        <section className="ds-section">
          <div className="ds-section-head">
            <span className="num">02 · Typography</span>
            <h2>Newsreader, Archivo, mono.</h2>
            <span className="dek">
              An editorial serif for voice, a sturdy sans for data, and mono
              only for literal code.
            </span>
          </div>
          {TYPE_SCALE.map((t) => (
            <div key={t.lab} className="ds-type-row">
              <span className="lab">{t.lab}</span>
              <span
                style={{
                  fontFamily: t.family,
                  fontSize: t.size,
                  fontWeight: t.weight,
                  lineHeight: t.lh,
                  letterSpacing: t.tr,
                  color: "var(--color-text-primary)",
                  textTransform: t.caps ? "uppercase" : "none",
                }}
              >
                {t.text}
              </span>
              <span className="spec">{t.spec}</span>
            </div>
          ))}
        </section>

        {/* 03 Spacing & shape */}
        <section className="ds-section">
          <div className="ds-section-head">
            <span className="num">03 · Spacing &amp; Shape</span>
            <h2>4-pt grid, small radii, soft shadows.</h2>
            <span className="dek">
              A tight spacing scale, print-like radii, and restrained
              navy-tinted elevation.
            </span>
          </div>

          <h3 className="ds-sub">Spacing</h3>
          <div style={{ maxWidth: 560 }}>
            {spacing?.tokens
              .filter((t) => t.cssVar.startsWith("--space-"))
              .map((t) => (
                <div key={t.cssVar} className="ds-space-row">
                  <span className="label">
                    {t.cssVar.replace("--space-", "space-")}
                  </span>
                  <span className="bar" style={{ width: `var(${t.cssVar})` }} />
                </div>
              ))}
          </div>

          <h3 className="ds-sub">Layout widths</h3>
          <div
            className="ds-row"
            style={{
              fontFamily: "var(--font-code)",
              fontSize: "var(--text-13)",
              color: "var(--color-text-secondary)",
            }}
          >
            {layout?.tokens.map((token) => (
              <span key={token.cssVar}>
                {token.cssVar} · {token.defaultValue}
              </span>
            ))}
          </div>

          <h3 className="ds-sub">Radii</h3>
          <div className="ds-tiles">
            {radii?.tokens.map((t) => (
              <div
                key={t.cssVar}
                className="ds-tile"
                style={{ borderRadius: `var(${t.cssVar})` }}
              >
                {t.cssVar.replace("--radius-", "r-")}
              </div>
            ))}
          </div>

          <h3 className="ds-sub">Rules</h3>
          <div className="ds-row">
            {borders?.tokens.map((token) => (
              <span key={token.cssVar}>
                {token.cssVar} · {token.defaultValue}
              </span>
            ))}
          </div>

          <h3 className="ds-sub">Elevation</h3>
          <div className="ds-tiles">
            {shadows?.tokens.map((t) => (
              <div
                key={t.cssVar}
                className="ds-tile"
                style={{
                  boxShadow: `var(${t.cssVar})`,
                  borderRadius: "var(--radius-md)",
                }}
              >
                {t.cssVar.replace(/^--(shadow|elevation)-/, "")}
              </div>
            ))}
          </div>

          <h3 className="ds-sub">Layer order</h3>
          <p className="ds-layer-dek">
            Lower layers cannot cover a higher layer. Use local artwork ordering
            only inside a component; every document-level floating surface uses
            this shared scale.
          </p>
          <ol className="ds-layer-scale" aria-label="Document layer order">
            {STACKING_LAYERS.map((layer) => (
              <li key={layer.token} className="ds-layer-row">
                <code>{layer.token}</code>
                <span>{layer.purpose}</span>
              </li>
            ))}
          </ol>

          <h3 className="ds-sub">Motion</h3>
          <div
            className="ds-row"
            style={{
              fontFamily: "var(--font-code)",
              fontSize: "var(--text-13)",
              color: "var(--color-text-secondary)",
            }}
          >
            {motion?.tokens.map((t) => (
              <span key={t.cssVar}>
                {t.cssVar.replace(/^--(motion|duration|distance|scale)-/, "")}{" "}
                {t.defaultValue}
              </span>
            ))}
          </div>
        </section>

        {/* 04 Components */}
        <section className="ds-section">
          <div className="ds-section-head">
            <span className="num">04 · Components</span>
            <h2>The building blocks.</h2>
            <span className="dek">
              Real primitives — the same components the site renders.
            </span>
          </div>

          <div className="ds-comp-grid">
            <div className="ds-comp ds-comp--wide">
              <h4>Buttons (real .btn system)</h4>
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
              <div className="ds-row" style={{ marginTop: "var(--space-4)" }}>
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
              <h4>Loading placeholder (real .skeleton)</h4>
              <p className="ds-component-note">
                Stands in for content that a control on the page has just
                requested. Never the first view of a page: its server HTML is
                complete.
              </p>
              <div className="skeleton ds-skeleton" aria-hidden="true" />
            </div>
            <div className="ds-comp">
              <h4>Chips (real)</h4>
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
              <h4>Data availability states (real)</h4>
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
              <h4>Search field (real, pill)</h4>
              <CountrySearchCombobox
                countries={[]}
                placeholder="Search countries, regions, institutions…"
                ariaLabel="Search"
                showShortcut
                showFilterIcon
              />
              <SearchField
                label="Directory search demonstration"
                placeholder="Search a research directory…"
              />
            </div>

            <div className="ds-comp">
              <h4>Field label (real)</h4>
              <FieldLabel htmlFor="ds-field-label" required>Name</FieldLabel>
              <SearchField
                id="ds-field-label"
                label="Name"
                placeholder="The label above names this field"
              />
            </div>

            <div className="ds-comp">
              <h4>Segmented control (real)</h4>
              <SegmentedControlDemo />
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Tooltip + InfoTip (real)</h4>
              <div
                className="ds-row"
                style={{
                  alignItems: "center",
                  fontFamily: "var(--font-body)",
                  fontSize: "var(--text-14)",
                  color: "var(--color-text-secondary)",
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

            <div className="ds-comp ds-comp--wide">
              <h4>Tabs (real .tab-nav)</h4>
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-5)",
                  borderBottom: "1px solid var(--color-border-default)",
                }}
              >
                {["Overview", "Data", "Compare", "Methodology"].map((label) => (
                  <button
                    key={label}
                    type="button"
                    className={`tab-nav${label === "Overview" ? " tab-nav--active" : ""}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="ds-comp">
              <h4>Provenance — SourceDot (real)</h4>
              <div
                className="ds-row"
                style={{
                  fontFamily: "var(--font-body)",
                  fontSize: "var(--text-14)",
                  color: "var(--color-text-secondary)",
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
              <h4>Provenance — SourceDot with a shared legend (real)</h4>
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
              <h4>Wide table — TableScroll (real)</h4>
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
                      <td>--header-height</td>
                      <td>Sticky header clearance</td>
                      <td>Anchors and keyboard focus on every page</td>
                      <td>styles/tokens.css</td>
                    </tr>
                  </tbody>
                </table>
              </TableScroll>
            </div>

            <div className="ds-comp ds-comp--wide" id="value-origin-note">
              <h4>Provenance — ValueOriginNote (real)</h4>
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
                  fontFamily: "var(--font-body)",
                  fontSize: "var(--text-14)",
                  color: "var(--color-text-secondary)",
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
              <h4>StatusDot (real)</h4>
              <div
                className="ds-row"
                style={{
                  fontFamily: "var(--font-body)",
                  fontSize: "var(--text-14)",
                  color: "var(--color-text-secondary)",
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
              <h4>Gov-type badges</h4>
              <div className="ds-row">
                {[
                  ["Parliamentary", "parl"],
                  ["Presidential", "pres"],
                  ["Semi-presidential", "semi"],
                  ["Monarchy", "mon"],
                  ["Theocracy", "theo"],
                ].map(([label, mod]) => (
                  <span key={mod} className={`gov-badge gov-badge--${mod}`}>
                    <span className="gov-badge__dot" aria-hidden="true" />
                    {label}
                  </span>
                ))}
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
                      fontFamily: "var(--font-body)",
                      fontSize: "var(--text-12)",
                      color: "var(--color-text-muted)",
                    }}
                  >
                    CIVICA INDEX · RESEARCH BETA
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
              <h4>Banners (real)</h4>
              <div style={{ display: "grid", gap: "var(--space-3)" }}>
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
              <div style={{ display: "grid", gap: "var(--space-3)" }}>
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
              <h4 id="explore-concepts">Explore dropdown</h4>
              <p className="ds-component-note">
                The header&rsquo;s Explore menu, shown open: a standard
                dropdown matching the Governance Evidence and Methodology
                menus, with two labeled groups — Start with a place and
                Research tools — as plain text links.
              </p>
              <ExploreMenuDemo />
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Full-screen atlas menu (real)</h4>
              <p
                style={{
                  margin: "0 0 var(--space-4)",
                  fontFamily: "var(--font-body)",
                  fontSize: "var(--text-13)",
                  color: "var(--color-text-muted)",
                  maxWidth: "48ch",
                }}
              >
                The hamburger opens the canonical full-viewport navigation:
                image-led browse destinations, research and methodology
                registers, search, status, and reference links. Escape closes it
                and keyboard focus remains inside while open.
              </p>
              <MobileNav />
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Section header (real)</h4>
              <SectionHeader
                eyebrow="Evidence"
                title="Readable structure."
                dek="The same SectionHeader primitive used across reader and methodology pages."
              />
            </div>

            <div className="ds-comp ds-comp--wide">
              <h4>Country directory (real)</h4>
              <p
                style={{
                  margin: "0 0 var(--space-4)",
                  fontFamily: "var(--font-body)",
                  fontSize: "var(--text-13)",
                  color: "var(--color-text-muted)",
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
                recorded colour gets a neutral ink tint
                (<code>--party-unassigned-*</code>). When the stored rows cannot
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

        {/* 05 Page hero */}
        <section className="ds-section">
          <div className="ds-section-head">
            <span className="num">05 · Page hero</span>
            <h2>One hero, everywhere.</h2>
            <span className="dek">
              The single <code>&lt;PageHero&gt;</code> shell every browse and
              landing page shares — full-bleed band, shared height, 1200px inner
              column, eyebrow → serif H1 → dek, with optional engraving, search,
              and chip slots. Only <code>/blog</code> and methodology pages opt
              out.
            </span>
          </div>
          {/* Real PageHero, rendered live. It is 100vw full-bleed by design, so
              it breaks out of this container exactly as it does on real pages.
              titleAs="p": this is a component SWATCH, not this page's actual
              title (that's the sr-only <h1> above) — a real page passes no
              titleAs and gets the default <h1>. */}
          <PageHero
            eyebrow="Section · Page"
            titleId="ds-page-hero-title"
            titleAs="p"
            title="Every page opens the same way."
            description="Eyebrow, serif headline, and a one-line standfirst on a full-bleed engraving band. Pages add a search field or filter chips through slots; the frame never changes."
            engraving={{
              src: "/hero-art/pages/home.webp",
              darkSrc: "/hero-art/pages/home-dark.webp",
            }}
            search={
              <CountrySearchCombobox
                countries={[]}
                placeholder="Optional search slot…"
                ariaLabel="Demo search"
              />
            }
          />
          <p
            style={{
              fontFamily: "var(--font-body)",
              fontSize: "var(--text-13)",
              color: "var(--color-text-muted)",
              maxWidth: "64ch",
              margin: "var(--space-5) 0 0",
              lineHeight: "var(--leading-normal)",
            }}
          >
            Import from <code>@/components/PageHero</code>. Props:{" "}
            <code>eyebrow</code>, <code>title</code>, <code>description</code>,{" "}
            <code>engraving</code> (light/dark asset), <code>search</code>,{" "}
            <code>chips</code>, <code>chipsAriaLabel</code> for an interactive
            chip group, and a trailing <code>children</code> slot for a stat
            strip or CTA. Given the same content it renders identical to the
            home, <code>/country</code>, and <code>/about</code> heroes.
          </p>
        </section>

        {/* 06 Voice */}
        <section className="ds-section">
          <div className="ds-section-head">
            <span className="num">06 · Voice</span>
            <h2>Clear, civic, dry.</h2>
            <span className="dek">
              Like a textbook written by a journalist. Factual, spare, a little
              warm.
            </span>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-7)",
            }}
          >
            <div
              style={{
                borderLeft: "2px solid var(--color-status-success)",
                padding: "var(--space-3) var(--space-5)",
              }}
            >
              <div
                style={{
                  fontFamily: "var(--font-body)",
                  fontWeight: "var(--font-weight-medium)",
                  fontSize: "var(--text-12)",
                  letterSpacing: "var(--tracking-caps)",
                  textTransform: "uppercase",
                  color: "var(--color-status-success)",
                }}
              >
                Do
              </div>
              <p
                style={{
                  fontFamily: "var(--font-heading)",
                  fontSize: "var(--text-18)",
                  color: "var(--color-text-primary)",
                  margin: "var(--space-3) 0 0",
                }}
              >
                &ldquo;France is a semi-presidential republic. The President and
                Prime Minister share executive power.&rdquo;
              </p>
            </div>
            <div
              style={{
                borderLeft: "2px solid var(--color-status-danger)",
                padding: "var(--space-3) var(--space-5)",
              }}
            >
              <div
                style={{
                  fontFamily: "var(--font-body)",
                  fontWeight: "var(--font-weight-medium)",
                  fontSize: "var(--text-12)",
                  letterSpacing: "var(--tracking-caps)",
                  textTransform: "uppercase",
                  color: "var(--color-status-danger)",
                }}
              >
                Don&apos;t
              </div>
              <p
                style={{
                  fontFamily: "var(--font-heading)",
                  fontSize: "var(--text-18)",
                  color: "var(--color-text-primary)",
                  margin: "var(--space-3) 0 0",
                }}
              >
                &ldquo;Dive into France&apos;s fascinating governmental
                landscape, where dual executives share the stage in an exciting
                political dance!&rdquo;
              </p>
            </div>
          </div>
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

      <footer className="ds-foot">
        <span>Civica Design System · v0.2</span>
        <span>June 2026</span>
      </footer>
    </div>
  );
}
