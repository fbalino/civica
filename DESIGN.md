---
name: Civica Design System
version: 0.4
updated: 2026-12-13
source: src/app/styles/tokens.css
canonical_preview: /design-system
tokens:
  color:
    surface_primary: var(--color-surface-primary)
    surface_secondary: var(--color-surface-secondary)
    surface_tertiary: var(--color-surface-tertiary)
    text_primary: var(--color-text-primary)
    text_secondary: var(--color-text-secondary)
    text_muted: var(--color-text-muted)
    border_default: var(--color-border-default)
    accent: var(--color-accent)
  typography:
    heading: var(--font-heading)
    body: var(--font-body)
    code: var(--font-code)
  spacing:
    scale: var(--space-1) through var(--space-9)
  navigation:
    mobile_divider_mix: var(--navigation-mobile-divider-mix)
    mobile_selection_mix: var(--navigation-mobile-selection-mix)
    icon_stroke: var(--stroke-icon-light)
  radius:
    sm: var(--radius-sm)
    md: var(--radius-md)
    lg: var(--radius-lg)
    xl: var(--radius-xl)
    control: var(--radius-control)
    chip: var(--radius-chip)
    search: var(--radius-search)
  elevation:
    raised_sm: var(--elevation-raised-sm)
    raised: var(--elevation-raised)
    raised_hover: var(--elevation-raised-hover)
    overlay: var(--elevation-overlay)
  border:
    hairline: var(--border-hairline)
    hairline_retina: var(--border-hairline-retina)
  legislature:
    seat_unattributed: var(--color-seat-unattributed)
    seat_unattributed_ring: var(--color-seat-unattributed-ring)
    seat_unattributed_stroke: var(--stroke-seat-unattributed)
    party_unassigned: var(--party-unassigned-1) through var(--party-unassigned-5)
---

# Civica Design System

## Overview

Civica uses a fine-press almanac system: warm ivory paper, ink-navy type, a terracotta editorial accent, hairline rules, artwork-led headers, and provenance-first data display. Tokens live in `src/app/styles/tokens.css`; the visual reference is `/design-system`.

Any page that does not feel like an extension of `/design-system` is off-system.

## Stylesheets

`src/app/globals.css` declares the layer order and imports what every page needs. A later layer beats an earlier one whatever the selector, so a component never has to out-specify the prose around it.

| Layer | Holds | Where |
| --- | --- | --- |
| `reset` | Tailwind's preflight | `src/app/globals.css` |
| (none) | Fonts and tokens | `src/app/styles/fonts.css`, `src/app/styles/tokens.css` |
| `base` | Element defaults, `.sr-only`, theme images | `src/app/styles/base.css` |
| `vendor` | Map library CSS: beats element defaults, loses to every Civica class | `src/components/factbook/maplibre.css`, `src/components/factbook/mapbox.css` |
| `shells` | Page containers, prose, hero, sidebars, site chrome | `src/app/styles/shells.css`, `src/app/styles/chrome.css` |
| `primitives` | Buttons, chips, banners, tables, tooltips, search | `src/app/styles/primitives.css` |
| `features` | One component | Beside the component, imported by it |
| `routes` | One route or route family | `src/app/styles/routes/`, imported by the page |

- Tailwind is here for its reset only. There are no utility classes and no Tailwind theme; do not add either.
- Import a stylesheet where its classes are used, never in the root layout. If a unit test renders the component, import its stylesheet from the page instead, because the test runner cannot load CSS.
- `npm run validate:css-usage` fails on a class no code names, on a class loaded only where it is not used, and on a route that uses a class it never loads. `-- --prune` deletes unused rules. It runs as part of `npm run validate:design-tokens`.
- Research components that no route renders keep their CSS beside them, so readers do not download it.

## Tokens

`tokens.css` has three parts. A new theme changes this file and nothing else, plus `src/app/styles/fonts.css` when the typeface changes.

1. **Palette** (`--palette-*`): raw OKLCH values, private to the file.
2. **Scales**: type, space, radius, motion, stacking, and page measures.
3. **Roles**: what components read, with paper (light) values, then dark ones. Roles that keep one value in both themes sit in the `@theme-independent` block with the reason.

`npm run validate:design-tokens` parses every stylesheet and TSX file. It allows nothing undefined, unread, or raw in colour and font family, no palette value outside `tokens.css`, and no undocumented breakpoint. Older raw sizes, spacing, weights, leading, tracking, radii, durations, and fixed inline styles are recorded per file in `scripts/design-token-baseline.json`, which only goes down: fix some, then run it with `-- --update-baseline`.

## Colors

Colours are OKLCH roles for light (`#FAF7F2` paper, `#0B1B2D` ink) and dark (`data-theme="dark"`):

- **Surfaces**: `--color-surface-primary` (the page), `--color-surface-secondary` (raised cards, tables, tooltips), `--color-surface-tertiary` (wells and fields), `--color-surface-hover`.
- **Text**: `--color-text-primary`, `--color-text-secondary`, `--color-text-muted`. `--color-text-body` and `--color-text-tertiary` serve existing prose and captions; `--color-text-faint` is for ornament that carries no meaning.
- **Borders**: `--color-border-default`, `--color-border-subtle`, `--color-border-hover`, `--color-border-strong`.
- **Signals**: `--color-accent`, `--color-status-*`.
- **Categories**: `--gov-*`, `--color-branch-*`, `--cat-*`, `--peer-*`, `--series-*`. Give each member its own light and dark value and never alias one to a status or series token. Every pair in a family stays at least 0.06 apart in OKLab, and at least 3:1 against both dark surfaces.

Tint with `color-mix(in oklab, …)`. Other colour spaces shift the hue: mixed in OKLCH, a blue banner on ivory comes out khaki. Lighten or darken with `--color-tint` and `--color-shade`.

## Typography

Use Newsreader for display and country/editorial headings through **`var(--font-heading)`** (`--font-weight-light` for hero and country masthead titles; `--font-weight-regular` for H2 and lower editorial headings). Canonical page H1 size is `var(--text-56)` except `/blog`, which keeps its editorial nameplate.

Use Archivo for body/interface text through **`var(--font-body)`**. **Monospace (`var(--font-code)`) is reserved for literal code/API snippets only** — never for labels, IDs, source/meta rows, eyebrows, tabs, or readable data. Eyebrow labels use Archivo + `text-transform: uppercase` + `--tracking-*`; aligned numeric columns use Archivo + `font-variant-numeric: tabular-nums`.

- **Sizes, weights, leading, tracking**: always consume `var(--text-*)`, named weights (`--font-weight-light` through `--font-weight-semibold`), the calibrated `--leading-*` tokens (`--leading-none` 1.2 through `--leading-loose` 2.1), and `--tracking-*` instead of raw pixel, weight, or em values. Headings default to `--leading-tight`; `<small>` is `--text-12`.

## Layout

Use one of four outer container widths, or the methodology layout:

- `.editorial-page` (`width="narrow"`, `--width-page-reading`) — short-form essays and blog posts.
- `.editorial-page--wide` (`width="wide"`, `--width-page-wide`) — filterable lists and changelogs.
- `.editorial-page--full` (`width="full"`, `--width-page-standard`) — standard product and editorial pages.
- `.editorial-page--reference` (`width="reference"`, `--width-reference-content` + standard `--space-6` gutters) — multi-pane reference surfaces (`/constitution`, `/country/[slug]`, Record articles).

The methodology layout, `.methodology-layout`, is the standard page width paired with a sticky `<ReaderSidebar>` (`--width-document-rail` + `--width-document-body`).

Every `/country/[slug]` tab (Factbook, Civica Data, Constitution) shares one reference surface built on `.factbook-body`, the shared `<FactbookSidebar>` / `<ReaderSidebar>` outline rail, and `<CountryJumpSearch>`.

**Hero sections** use `<PageHero>` (`src/components/PageHero.tsx`): full-bleed band (`width: 100vw; margin-left: calc(50% - 50vw)`), shared `var(--hero-height)`, 1200px inner column, optional artwork, left-protecting scrim, and on-mount stagger. Country mastheads (`.factbook-hero--art`) follow the same geometry and theme-aware CSS background crop tokens (`--position-home-hero-art`, `--position-country-hero-art`, `--position-country-hero-art-mobile`, `--position-page-hero-art`). `<PageHero>` renders the `Editorial illustration · AI-assisted, non-documentary` link and country mastheads render the `Editorial engraving` / `Editorial image` disclosure linking to `/licensing#imagery` via `.factbook-hero-caption` (`pointer-events: auto` on the link inside a `pointer-events: none` container). Engraving tone/contrast rules live in `plan/decisions/engraving-color-contract-v1.md` and are verified with `npm run validate:engraving-color-contract`.

### Alternative text

Every image is either **meaningful** (descriptive `alt`) or **decorative** (`alt=""`, and inline SVG icons add `aria-hidden="true"` + `focusable="false"`). `npm run validate:alt-text-policy` enforces this contract.

- **Screen-reader-only text**: use `.sr-only`; add `aria-hidden="true"` only when removing trap/ornamental elements from the accessibility tree.
- **Flags (`<CountryFlag>`)**: required `decorative` prop (`true` whenever a visible country name sits beside it; `false` only for standalone flag legends).
- **Portraits (`<LeaderPortrait>`)**: `alt="" aria-hidden` (name renders next to portrait; `<Tooltip triggerRole="img">` exposes office/credit).
- **Maps, charts & lightbox thumbs**: data visualizations (map, hemicycle, eigenvalue/trend/compass charts) carry `aria-label` or `<title>`/`<desc>` plus tabular equivalents; a drawing whose shapes are pointer links (the organization map) is `aria-hidden`, with an `.sr-only` `role="img"` beside it that names and describes it; gallery thumbnails and lightboxes with adjacent captions use `alt=""`.
- **Hero art, engravings & blog figures**: decorative (`alt="" aria-hidden="true"`), described once by the visible disclosure caption.
- **Organization marks & icons**: org marks are meaningful only when unlabelled on a row; UI icons always carry `aria-hidden="true" focusable="false"`.

## Elevation, Shapes & Motion

- **Spacing & rules**: use `var(--space-*)` and `var(--border-hairline)` (`var(--border-hairline-retina)` where high-DPI sharpening is needed).
- **Elevation**: use soft navy-tinted surfaces via `var(--elevation-raised-sm)`, `var(--elevation-raised)`, `var(--elevation-raised-hover)`, and `var(--elevation-overlay)` paired with 1px hairline borders. Legacy `--shadow-hard*` names alias soft values and remain for backwards compatibility.
- **Shapes**: structural surfaces use `var(--radius-sm)` (4px) through `var(--radius-2xl)` (24px, default card `var(--radius-lg)`). Interactive pills and controls are fully rounded: buttons use `var(--radius-control)`, search inputs use `var(--radius-search)`, and **every chip, pill, and badge uses `var(--radius-chip)` (9999px)**.
- **Stacking, motion & breakpoints**: use `--z-base` through `--z-toast`, `--duration-*` + `--ease-*`, and `--header-height` (56px). Media queries use 480, 640, 768, 960, 1200, or 1280px, or the 1px complement; use a container query when the switch depends on the component rather than the page.
- **Clearance under sticky bars**: `html` sets `scroll-padding-top` once in `src/app/styles/base.css`, for `#anchors` and for items reached with Tab. A page that docks a second bar under the header sets `--docked-bar-height` in the `html:has(...)` rules beside it, to the bar's tallest height at each width. Elements add no header offset of their own.
- **Theme and first paint**: the inline script from `src/lib/theme.ts` stamps `data-theme` in `<head>` before anything is drawn, and nothing animates on load. Anything that differs by theme is switched in CSS from `data-theme`, never chosen in a first render.
- **Entrance motion**: `<Reveal>` and its siblings (`src/components/motion/Reveal.tsx`) reveal once 48px are on screen. Reduced motion changes only the starting state, never which element renders.

## Components

Build with shared primitives before adding custom markup or CSS:

- **`<Breadcrumbs>` (`src/components/editorial/Breadcrumbs.tsx`)**: the one trail, starting at Home. Pass items to `<EditorialPage breadcrumbs>`, or use `<SmartBreadcrumbs>` where the URL is the trail.
- **`EditorialPage`, `SectionHeader`, `Banner`, `DataTable`, `SourceDot` / `SourceDotLegend`**: canonical structural and provenance primitives. Repeated rows (Factbook facts, Bills) share a single `SourceDotLegend`.
- **Reaching source dots from the keyboard**: every value keeps its dot, and `<SourceDotNavigation>` (mounted once in the root layout) makes each table, section, or aside one tab stop. Arrow keys, Home, and End move between its dots; in a table, up and down stay in the column, and the stop follows the reader to the row they are on. Each dot is announced with its full provenance. Put `data-source-dot-group` on each card of a long list, so a card's sources are the next Tab from its controls. Without JavaScript every dot is its own tab stop.
- **`TableScroll` (`src/components/editorial/TableScroll.tsx`)**: the only wrapper for a table that may be wider than its column; `DataTable` and `MarkdownContent` include it. While the table overflows, it is a named region that takes focus and scrolls with the arrow keys.
- **`SortableDataTable` (`src/components/editorial/SortableDataTable.tsx`)**: a table readers can sort, inside `TableScroll`. A long name wraps at 40 characters, so one row never pushes the later columns out of view; only the last column may be wider.
- **`NavDropdown` (`src/components/NavDropdown.tsx`)**: every header dropdown. It opens on hover or with its button and closes on Escape; closed panels are not rendered. A section with its own page shows its label as a link with a separate chevron button.
- **`.skip-link`**: the first element of every page, visible on focus, leading to `#main-content`.
- **`.source-note`**: add to small source-credit text outside `p`, `li`, and `td` so its links are underlined.
- **`--color-on-accent`**: text on an accent or category fill. White in light mode, dark in dark mode, where those fills are light.
- **Pills, chips & badges (2-size closed contract)**: every pill uses Archivo, `border-radius: var(--radius-chip)`, `line-height: 1.15`, mixed case, and one of two sizes:
  - **Small (`sm`)**: `var(--text-12)`, `padding: var(--chip-pad-y) var(--chip-pad-x)` — `<Chip>` / legacy `<Pill>` (`.ui-chip`, `src/components/editorial/Pill.tsx`), `.gov-badge` + `.gov-badge--{parl,pres,semi,mon,theo}`, `.factbook-meta-pill--government`, `.pulse-event-source-chip`, `.api-method-badge`. Tinted pills pair `var(--color-text-primary)` with `color-mix(in oklab, hue 16%, var(--color-surface-primary))` background and `32%` border; gov pills anchor hue on the leading status dot.
  - **Medium (`md`)**: `var(--text-13)`, `padding: var(--chip-pad-y-md) var(--chip-pad-x-md)` — `<Chip size="md">`, `.editorial-chip` (tones: `.editorial-chip--{active,sage,sand,rose,blue,accent}`), `.constitution-country-chip`, `.constitution-topic-chip`, `.elsys-chip`, `.index-continent-chip`, `.record-tag-chip`.
- **`Button` (`src/components/editorial/Button.tsx`)**: `.btn--primary`, `.btn--secondary`, `.btn--tertiary`, `.btn--text` across `.btn--sm` / `.btn--lg`.
- **`SegmentedControl` (`src/components/editorial/SegmentedControl.tsx`)**: pill well for mutually exclusive toggles.
- **`FilterChip` (`src/components/editorial/FilterChip.tsx`)**: one choice in a filter row (`.editorial-chip`). Pass `href` when the filter lives in the URL, `onClick` when the page filters in place.
- **`FieldLabel` (`src/components/editorial/FieldLabel.tsx`)**: label above a form field, with the required mark.
- **Dates and numbers (`src/lib/i18n/presentation.ts`)**: `formatPublicDate(value, "short" | "long" | "month" | "dateTime")` and `formatPublicNumber(value)`. Dates are UTC and clock times say so.
- **Search fields (`CountrySearchCombobox`, `GlobalSearch`)**: full `--radius-search` with leading magnifier and `useJurisdictionDirectory`; focus stays in the field while arrow keys move the active result, and an unmatched search says so (use `directoryScope="sovereign"` where restricted).
- **`<CountryDirectory>` (`src/components/country/CountryDirectory.tsx`)**: canonical A–Z grid with exceptional-status suffixes only.
- **`DataValueState` (`src/components/DataValueState.tsx`)**: canonical observed/disputed/absence chip rendering; never substitute `—` or `0` for absent values.
- **`ValueOriginNote` (`src/components/provenance/ValueOriginNote.tsx`)**: publisher-attribution marker registered in `src/lib/provenance/publisher-attribution-registry.ts` and enforced by `npm run validate:publisher-attribution`.
- **`Tooltip` / `InfoTip` (`src/components/editorial/Tooltip.tsx`)**: instant portalled tooltip replacing native `title` attributes.
- **`SingleSelectMenu` (`src/components/editorial/SingleSelectMenu.tsx`)**: canonical listbox filter popover with Lucide `ChevronDown`.
- **`ExploreMenuPanel` (`src/components/ExploreMenuPanel.tsx`, links in `src/components/exploreNavItems.ts`), `MobileNav`, `CookieConsentBanner` (`src/lib/analytics/consent.ts`), `IntentLink`**: shared chrome, menu, consent, and hover-prefetch primitives.
- **`CivicaLogo` (`src/components/CivicaLogo.tsx`)**: CSS mask from `public/brand/civica-logo-mask.svg` (regenerate from `public/civica-logo.svg` via `node scripts/generate-civica-logo-mask.mjs`).
- **Country Reference & Charts**: `FactbookSection` (`src/app/styles/routes/factbook.css`), `FactbookLegislatureChart` (`src/lib/legislatures/majority.ts`, `src/lib/legislatures/seat-attribution.ts`), `ConstitutionReader`, `<EigenvalueChart>` (`src/components/methodology/EigenvalueChart.tsx`), `<IndicatorTrendChart>` (`src/components/ci/IndicatorTrendChart.tsx` using `src/lib/ci/dimension-colors.ts`), `<IdeologyCompass>` (`src/components/parties/IdeologyCompass.tsx`), and `<MarkdownContent>` (`src/components/content/MarkdownContent.tsx`). Tabs use Archivo with normal casing.

## Editorial layout classes

Reader pages compose the shells and primitives without page-local `<style>` blocks.

### Picking the layout — read this before writing a new page

| Page type | Class / prop | Width | Sidebar? | Examples |
| --- | --- | --- | --- | --- |
| Methodology page or subpage | `<EditorialPage className="methodology-layout">` + `<ReaderSidebar>` | `--width-page-standard` | Yes (sticky, left) | `/methodology`, `/methodology/approach`, `/civica-index/methodology`, `/country/methodology/reconciliation`, `/civica-index/methodology/peer-grouping`, `/civica-index/methodology/pulse` |
| Multi-section legal / policy document | `<EditorialPage className="methodology-layout">` + `<ReaderSidebar>` | `--width-page-standard` | Yes (sticky, left) | `/privacy`, `/terms` |
| Filterable list / changelog | `<EditorialPage width="wide">` | `--width-page-wide` | No | `/civica-index/pulse-changelog` |
| Standard product / editorial page | `<EditorialPage width="full">` | `--width-page-standard` | No | Atlas-scale layouts |
| Multi-pane reference surface | `<EditorialPage width="reference">` | reference + gutters | Optional | `/constitution`, `/country/[slug]` tabs, Record articles |
| Short-form editorial / blog | `<EditorialPage>` (default `width="narrow"`) | `--width-page-reading` | No | Single-topic blog posts, short essays |

Browse/landing pages wrap `<PageHero>` above one of these container rows. Page exclusions from `<PageHero>`: `/blog` (nameplate), methodology pages (`methodology-layout`), and compact interactive tools (`/civica-conditions`). `DESIGN.md` governs width selection over component-prop docstrings if they conflict.

Key classes: page headers (`.editorial-page-title`, `.editorial-page-subtitle`, `.editorial-page-meta`), `.editorial-section`, cards/filters (`.editorial-card`, `.editorial-filter-bar`, `.editorial-chip`, `.editorial-pagination`, `.editorial-empty`, `.editorial-footer-nav`), and methodology blocks (`.meth-abstract`, `.meth-num`, `.meth-weights-bar`, `<ScorePosition>`, `.meth-version-strip`, `.meth-figure`).

## Do's & Don'ts

- Do verify tokens and components on `/design-system` before building UI.
- Do use role tokens, canonical `<Chip>` / `.ui-chip` / `.editorial-chip` pill classes, and `SourceDot`.
- Do keep the Atlas primary and label Index / Pulse clearly as beta research experiments.
- Don't invent new page widths, ad-hoc buttons, square-cornered pills, or local color themes.
- Don't hide source, license, or freshness provenance.
