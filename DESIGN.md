---
name: Civica Design System
version: 1.0
updated: 2026-12-25
source: src/app/styles/tokens.css
canonical_preview: /design-system
tokens:
  surface: var(--surface-page), var(--surface-raised), var(--surface-sunken)
  ink: var(--ink-1), var(--ink-2), var(--ink-3)
  rule: var(--rule-hair), var(--rule-mid)
  control: var(--accent), var(--on-accent)
  data: var(--class-*), var(--form-*), var(--branch-*), var(--publisher-*), var(--series-*), var(--party-*), var(--seq-*)
  type: var(--font), var(--text-12) through var(--text-88), var(--text-poster)
  space: var(--s-half), var(--s-1) through var(--s-24)
  page: var(--page), var(--margin)
  motion: var(--duration-quick), var(--duration-base), var(--duration-slow), var(--duration-draw)
---

# Civica Design System

## Overview

Civica is set in the Swiss tradition: one grotesque, a near-white page, ink, thin lines, and a grid. The page is neutral so that colour can belong to data. Corners are square and nothing casts a shadow. Tokens live in `src/app/styles/tokens.css`; every token and component is drawn at `/design-system`, and every chart at `/design-system/charts`. The owner chose this direction on 2026-12-25 (APR-D181 in `plan/DECISIONS.md`).

A page contains no colour, size, spacing, easing, or chart drawing of its own. If something is missing, add it to the system and to `/design-system` first, then use it.

## Stylesheets

`src/app/globals.css` declares the layer order and imports what every page needs. A later layer beats an earlier one whatever the selector, so a component never has to out-specify the prose around it.

| Layer | Holds | Where |
| --- | --- | --- |
| `reset` | Tailwind's preflight | `src/app/globals.css` |
| (none) | Fonts, tokens, keyframes | `src/app/styles/fonts.css`, `src/app/styles/tokens.css`, `src/app/styles/motion.css` |
| `base` | Element defaults, form controls, `.sr-only`, theme images | `src/app/styles/base.css` |
| `vendor` | Map library CSS: beats element defaults, loses to every Civica class | `src/components/factbook/maplibre.css`, `src/components/factbook/mapbox.css` |
| `shells` | Page grid, page header, plate, section strip, prose, sidebars, site chrome | `src/app/styles/shells.css`, `src/app/styles/chrome.css` |
| `primitives` | What a reader presses or fills in; tables, facts, and notes; what floats over the page; source dots, breadcrumbs, and flags | `src/app/styles/controls.css`, `src/app/styles/data.css`, `src/app/styles/floating.css`, `src/app/styles/primitives.css` |
| `features` | One component | Beside the component, imported by it |
| `routes` | One route or route family | `src/app/styles/routes/`, imported by the page |

- Tailwind is here for its reset only. There are no utility classes and no Tailwind theme; do not add either.
- Import a stylesheet where its classes are used, never in the root layout. If a unit test renders the component, import its stylesheet from the page instead, because the test runner cannot load CSS.
- `npm run validate:css-usage` fails on a class no code names, on a class loaded only where it is not used, and on a route that uses a class it never loads. `-- --prune` deletes unused rules. It runs as part of `npm run validate:design-tokens`.
- Research components that no route renders keep their CSS beside them, so readers do not download it.

## Tokens

`tokens.css` has three parts: scales (type, space, page grid, lines, motion, stacking), colours (one value per theme), and the few colours that keep one value because they lie on a picture or a map. Every other file reads them. `/design-system` lists them from the file itself.

`npm run validate:design-tokens` parses every stylesheet and TSX file. It fails on:

- a token nothing defines, a token nothing reads, and a colour with no dark value;
- a raw colour anywhere but a token block, a raw font family, and an undocumented breakpoint;
- a shadow, a rounded corner, capitals by CSS, and keyframes outside `src/app/styles/motion.css`.

Older raw sizes, spacing, weights, leading, tracking, durations, and fixed inline styles are recorded per file in `scripts/design-token-baseline.json`, which only goes down: fix some, then run it with `-- --update-baseline`.

## Colors

- **Page**: `--surface-page`, `--surface-raised` (fields, cards), `--surface-sunken` (hover, wells). No text sits on a saturated field.
- **Ink**: `--ink-1` to read, `--ink-2` to support, `--ink-3` for sources and captions.
- **Lines**: `--rule-hair` separates, `--rule-mid` outlines a control, and a line of ink (`--stroke` wide) starts a section.
- **Controls**: `--accent` with `--on-accent` for the pressed button of a set and the primary action.
- **State**: `--status-*` for a system or a form, `--source-live` and `--source-frozen` for a feed that runs or is fixed. Never for a country. `<SourceDot>` says the same by shape, without a colour.

Colour that carries data has a role, never a page choice:

| Set | Names | Where |
| --- | --- | --- |
| `--class-*` | V-Dem Regimes of the World, four classes | World maps and state tiles, their keys, the small mark on a masthead and in a directory |
| `--form-*` | Constitutional form as the CIA Factbook words it | The Atlas map by form of government |
| `--branch-*` | Electorate, executive, legislative, judicial | Government map, officeholders |
| `--publisher-*` | A publisher, the same on every page: `publisherColor()` in `src/lib/charts/palette.ts` | Source comparisons, indicators of one country |
| `--series-*` | Compared countries and other named things, in order | Compare, regions, organization types |
| `--party-*` | Parties without a recorded colour, largest first | Chambers, elections |
| `--seq-*` | How much, least to most | Income groups, coverage, amounts |
| `--below-*`, `--reference`, `--above-*` | Around a named value; neither side is the good one | Differences |
| `--here` | The one country, party, or point the figure is about | Distributions, rankings |
| `--mark`, `--mark-soft`, `--interval`, `--nodata`, `--nodata-line` | No identity, context, interval, nothing to show | Every chart |

No colour is a verdict: classes and forms are names of similar weight, in no order, and never run from green to red. `src/lib/charts/palette.test.ts` measures every set in both themes for 3:1 against the page, separation for colour-blind readers, and readable labels on fills. The validator's own report is kept in `src/lib/charts/palette-validation.json`. Mix colours `in oklab`.

## Typography

One family, Civica Grotesk, inherited from `body` as `--font`; no rule sets a family. **Monospace (`--font-code`) is for literal code and API snippets only.** The face has no italic: the browser slants the upright for emphasis and never fakes a weight.

- **Sizes** `--text-12` to `--text-88` are named in pixels; 28 and up step down on a phone by themselves. `--text-poster` is a country's name, sized by `posterLines()` in `src/lib/text/poster.ts`.
- **Weights** `--weight-text`, `--weight-label`, `--weight-head`. Headings are `--weight-head`.
- **Leading** `--lead-head`, `--lead-snug`, `--lead-small`, `--lead-text`.
- **Tracking** `--track-*` only tightens large type. Labels are in sentence case, never capitals, never spaced out.
- Aligned numbers use `font-variant-numeric: tabular-nums`.
- **Links** are ink with a quiet line under them. Navigation, cards, and buttons drop the line.

## Layout

Every page sits on one grid: `--page` (1440px) wide with `--margin` at each side, so its left edge meets the header and the footer. Running text keeps `--width-text`; tables and figures may use the whole grid. Tracks inside the grid are `--rail`, `--rail-compact`, `--context`, and `--plate`. Space is `--s-*`, named in steps of 4px.

### Picking the layout

| Page type | Use | Examples |
| --- | --- | --- |
| Browse, tool, landing | `<PageHeader>`, then `.page` or `<EditorialPage width="full">` | `/elections`, `/parties`, `/compare` |
| Document with sections | `<MethodologyLayout>`: contents on the left, text on the right | `/methodology/*`, `/privacy`, `/terms`, `/policies` |
| Long page read by section | `<PageHeader>` and `<SectionNav>` | `/design-system` |
| Country page | `<CountryMasthead>`, `<CountryTabBar>`, then `.page` | `/country/[slug]` and its tabs |
| Only prose | `<EditorialPage>` (default `width="text"`) | `/contact` |

- **`<PageHeader>` (`src/components/PageHeader.tsx`)** opens a page: `title`, `description`, `breadcrumbs`, `plate`, `display` for a title of one or two words, and search or filters as children. Nothing goes above the title but breadcrumbs, and nothing goes behind it.
- **`<Plate>` (`src/components/Plate.tsx`)** is the only way art appears: framed, captioned, and never behind words. It always adds "Editorial illustration, AI-assisted, non-documentary" with a link to `/licensing#imagery`. Use art only where it shows something the page is about.
- **`<SectionNav>` (`src/components/SectionNav.tsx`)** is the strip that stays at the top edge. The header scrolls away; one strip at most is docked. A page that docks another bar sets `--docked-bar-height` in `src/app/styles/base.css`, and `scroll-padding-top` clears it for anchors and for Tab. Elements add no offset of their own.
- **Breakpoints** are 480, 640, 768, 960, 1200, and 1280px, or the 1px complement. Use a container query when the switch depends on the component.

### Alternative text

Every image is either **meaningful** (descriptive `alt`) or **decorative** (`alt=""`, and inline SVG icons add `aria-hidden="true"` + `focusable="false"`). `npm run validate:alt-text-policy` enforces this contract.

- **Screen-reader-only text**: use `.sr-only`; add `aria-hidden="true"` only when removing trap/ornamental elements from the accessibility tree.
- **Flags (`<CountryFlag>`)**: required `decorative` prop (`true` whenever a visible country name sits beside it; `false` only for standalone flag legends).
- **Portraits (`<LeaderPortrait>`)**: `alt="" aria-hidden` (name renders next to portrait; `<Tooltip triggerRole="img">` exposes office/credit).
- **Maps, charts & lightbox thumbs**: data visualizations (map, hemicycle, eigenvalue/trend/compass charts) carry `aria-label` or `<title>`/`<desc>` plus tabular equivalents; a drawing whose shapes are pointer links (the organization map) is `aria-hidden`, with an `.sr-only` `role="img"` beside it that names and describes it; gallery thumbnails and lightboxes with adjacent captions use `alt=""`.
- **Plates & blog figures**: decorative (`alt="" aria-hidden="true"`), described once by the visible disclosure caption.
- **Organization marks & icons**: org marks are meaningful only when unlabelled on a row; UI icons always carry `aria-hidden="true" focusable="false"`.

## Shape, motion, stacking

- **Shape**: square corners, `--hair` lines, no shadows. A floating surface has a line of ink around it. Only a mark that stands for a point is round (`--radius-mark`).
- **Motion**: `--duration-quick` for hover and press, `--duration-base` for popovers and dimming, `--duration-slow` for arrivals, `--duration-draw` for the first drawing of a figure. `--ease-steady` is only for what turns or drifts without an end. Things that arrive use `--ease-out`; things that travel or are drawn use `--ease-in-out`. The keyframes in `src/app/styles/motion.css` are the only ones. Words, numbers, and axes are readable from the first frame and never move. A figure draws once, in about a second, and is complete without scripts, in print, and in a saved page. With reduced motion nothing travels.
- **Stacking**: `--z-base` to `--z-toast`.
- **Theme and first paint**: the inline script from `src/lib/theme.ts` stamps `data-theme` before anything is drawn. Anything that differs by theme is switched in CSS (`.theme-light-only`, `.theme-dark-only`), never chosen in a first render.

## Components

Build with shared parts before adding markup or CSS:

- **`<Breadcrumbs>` (`src/components/editorial/Breadcrumbs.tsx`)**: the one trail, starting at Home. Pass items to `<EditorialPage breadcrumbs>`, or use `<SmartBreadcrumbs>` where the URL is the trail.
- **`EditorialPage`, `SectionHeader`, `SourceDot` / `SourceDotLegend`**: canonical structural and provenance primitives. Repeated rows (Factbook facts, Bills) share a single `SourceDotLegend`.
- **`SourceCard` (`src/components/sources/SourceCard.tsx`)**: every figure Civica chose between publishers. The figure is the control; its card opens on rest, press, Enter, or tap, and says why this value is shown, what the others are, and each step. Two dots after a figure mean that two publishers differ for the year shown. Never print a code, a field key, or the resolver's own wording: `src/lib/factbook/reconcile/reader-language.ts` is the one map from codes to words, and its test fails when a code has none.
- **`SourceComparison` (`src/components/sources/SourceComparison.tsx`)**: one fact as several publishers give it, `inline` beside a value, as a `row` in `SourceComparisonList`, or as a `figure`. All sizes read the panel from `buildFactSourcePanel`. Filled is the figure shown, open another measurement, a diamond a forecast; records of one producer are joined. A gap compares only figures printed for one year and measured one way, and is marked as Civica's arithmetic.
- **`SourceMark`, `SourceLine`, `SourceNotes`**: numbers for publishers and letters for Civica's arithmetic, given in reading order by `createSourceNotes` (`src/lib/provenance/source-notes.ts`). Cite in the page's own body, list once at its foot.
- **`SourceDot`**: a small square for a sourced value on a page without numbered notes. Filled is still updated, open a fixed edition.
- **Reaching source dots from the keyboard**: every value keeps its dot, and `<SourceDotNavigation>` (mounted once in the root layout) makes each table, section, or aside one tab stop. Arrow keys, Home, and End move between its dots; in a table, up and down stay in the column, and the stop follows the reader to the row they are on. Each dot is announced with its full provenance. Put `data-source-dot-group` on each card of a long list, so a card's sources are the next Tab from its controls. Without JavaScript every dot is its own tab stop.
- **Tables (`src/components/editorial/DataTable.tsx`)**: `DataTable` takes `columns` and `rows`. A column with a `sortValue` gets a button in its heading; an empty cell says which kind of absence it is; `priority` decides which columns leave first where there is no room, and "Show every column" brings them back without scripts. `narrow="stack"` turns rows of words into short lists on a phone; figures scroll sideways under a name that stays. `limit` starts with the first rows. `Table` is the same look for one written by hand. Both sit in `TableScroll`, which is a named region with a tab stop only while the table overflows.
- **Header (`src/components/SiteHeader.tsx`)**: the links in `src/components/exploreNavItems.ts`, `src/components/indexNavItems.ts`, `src/components/methodologyNavItems.ts`, and `src/components/editorialNavItems.ts`, read by `NavLinks` on a wide screen and `MobileNav` on a phone. `NavDropdown` opens on hover or with its button and closes on Escape. `useHeaderPanel` runs the two panels under the bar: the phone menu, which takes the page behind it out of reach, and `HeaderSearch` (Command or Control K).
- **Footer (`src/components/SiteFooter.tsx`)**: what the header does not offer. The links under "Footer invariants" in `AGENTS.md` stay.
- **`BrandMark` (`src/components/BrandMark.tsx`)**: six tiles, as on the world map. `CivicaLogo` (`src/components/CivicaLogo.tsx`) remains on the administration pages and in social cards.
- **`.skip-link`**: the first element of every page, visible on focus, leading to `#main-content`.
- **`Button` (`src/components/editorial/Button.tsx`)**: `primary` (one in a view), `secondary`, `quiet`, `danger`, `text`; `md` and `sm`. With `href` it is a link, and a file is never prefetched. `busy` keeps its place and the focus. `.icon-button` is a square the size of a fingertip around one icon.
- **Links**: ink with a quiet line. `.link-quiet` for sources and asides, `.link-plain` where every name is a link.
- **Choosing**: `SegmentedControl` for one of two to five, all on show (radio buttons, or links with `hrefFor`); `Select` for one of a list, the browser's own control; `MultiSelect` for several of a long list; `Toggle` for filters where several can be on; `Tabs` only for views that stand alone. `Filters` holds the ones above a list.
- **Fields (`src/components/editorial/Field.tsx`)**: `TextField`, `TextArea`, `Select`, `Checkbox`, `Radio`, `FieldGroup`. Every field has a label; its hint stays on show and its error says how to put it right, and both are tied to it. A form is `.form`.
- **`SearchField` (`src/components/editorial/SearchField.tsx`)** finds something in what is on the page.
- **`Tag` (`src/components/editorial/Tag.tsx`)**: a name in a thin frame, or a state of a system, review, or form with a small mark. Never a country's state, never pressed.
- **`Notice`, `Note`, `EmptyState` (`src/components/editorial/Notice.tsx`)**: the state of this page; an aside to what is above; what stands where a list would be. An outage is a `Notice`, never an `EmptyState`.
- **`DefinitionRows` (`src/components/editorial/DefinitionRows.tsx`)** for one thing with many properties; `Disclosure` (`src/components/editorial/Disclosure.tsx`) for what is folded away; `Pagination` and `ShowMore` (`src/components/editorial/Pagination.tsx`) for long lists; `Skeleton` (`src/components/editorial/Skeleton.tsx`) only after a press.
- **Over the page**: `Tooltip` and `InfoTip` (`src/components/editorial/Tooltip.tsx`) for a few words; `Popover` (`src/components/editorial/Popover.tsx`) for a card about one thing, a bottom sheet on a phone; `Sheet` (`src/components/editorial/Sheet.tsx`) is the only modal, the browser's own dialog. An element marked `data-close` closes the card or sheet it is in. All three take their place from `src/lib/ui/placement.ts`.
- **One implementation**: `src/lib/design/one-implementation.test.ts` fails when a page writes its own select, checkbox, table, details, dialog, tabs, or `btn`, and when a component in `src/components/editorial` is missing from the registry in `src/app/design-system/registry/`.
- **Dates and numbers (`src/lib/i18n/presentation.ts`)**: `formatPublicDate(value, "short" | "long" | "month" | "dateTime")` and `formatPublicNumber(value)`. Dates are UTC and clock times say so.
- **`CountrySearchCombobox` (`src/components/CountrySearchCombobox.tsx`)**: every country search, with `useJurisdictionDirectory`; focus stays in the field while arrow keys move the active result, and an unmatched search says so (use `directoryScope="sovereign"` where restricted).
- **Country pages**: `<CountryMasthead>` (`src/components/country/CountryMasthead.tsx`) sets the name as large as its column allows, with `<ClassMark>` beside V-Dem's class, `<LocatorMap>`, `<StatPairs>`, and a `<Plate>`; `src/components/factbook/FactbookHeaderStrip.tsx` brings the records to it. `<AnswerStrip>` (`src/components/country/AnswerStrip.tsx`) gives the four answers under it, always four; `chamberAnswer()` in `src/lib/country/chamber-answer.ts` words the third.
- **`<Almanac>` (`src/components/almanac/Almanac.tsx`)**: the Factbook of one place. `src/lib/almanac/build.ts` puts every stored value in exactly one row: a run of years, male and female, the parts of a whole, a set, a table side by side, or plain text. A shape is used only when every value fits it. `src/lib/almanac/plan.ts` says which subject and theme a heading goes under; one nobody planned for lands in the last theme. `<ThumbIndex>` is the index in the margin, `<LongText>` and `<Unfold>` keep long parts closed, and all of it is whole without scripts and on paper.
- **Small figures in rows (`src/components/charts/inline`)**: `YearRun`, `PartsBar`, `AmountBars`, `AgeBars`, `SeatMeter`. Each prints every value it draws.
- **`<CountryDirectory>` (`src/components/country/CountryDirectory.tsx`)**: countries from A to Z, with V-Dem's class or the flag before each name and exceptional statuses under it. `<LetterPicker>` leads down the list, and on a phone shows one letter at a time.
- **`<StateTiles>` (`src/components/charts/world/StateTiles.tsx`)**: one tile for one sovereign state, as a map, by class, or from A to Z. It takes the layers of `<WorldMap>`.
- **`<FigureSection>` (`src/components/editorial/FigureSection.tsx`)**: a finding and its notes beside a figure. A single kit figure does the same with `beside`.
- **`DataValueState` (`src/components/DataValueState.tsx`)**: the words for a value that is missing, unknown, not applicable, not observed, or withheld, with the pale hatch every chart uses for absence; a disputed value is still shown. Never substitute `—` or `0` for absent values.
- **`ValueOriginNote` (`src/components/provenance/ValueOriginNote.tsx`)**: publisher-attribution marker registered in `src/lib/provenance/publisher-attribution-registry.ts` and enforced by `npm run validate:publisher-attribution`.
- **`CookieConsentBanner` (`src/lib/analytics/consent.ts`), `IntentLink`**: consent, and links that prefetch on intent.
- **Charts**: import from `@/components/charts` and its families (`power`, `world`, `time`, `distribution`). Every figure takes a headline that states the finding, a description, and a source, and carries its table. No chart is drawn outside the kit.
- **Before the kit**: `FactbookLegislatureChart` (`src/lib/legislatures/majority.ts`, `src/lib/legislatures/seat-attribution.ts`), `ConstitutionReader`, `<EigenvalueChart>` (`src/components/methodology/EigenvalueChart.tsx`), `<IndicatorTrendChart>` (`src/components/ci/IndicatorTrendChart.tsx` using `src/lib/ci/dimension-colors.ts`), `<IdeologyCompass>` (`src/components/parties/IdeologyCompass.tsx`), and `<MarkdownContent>` (`src/components/content/MarkdownContent.tsx`). They give way to the kit as each page is rebuilt.

## Do's & Don'ts

- Do look at `/design-system` before building.
- Do write one finding as the headline of a chart, and keep its source beside it.
- Do keep the Atlas primary and label Index and Pulse as beta research.
- Don't put a label above a page title, number sections that are not a sequence, or set capitals.
- Don't place colour behind text, or give a class colour another meaning beside it.
- Don't hide source, license, or freshness.
