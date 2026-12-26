---
name: Civica Design System
version: 1.1
updated: 2026-12-25
source: src/app/styles/tokens.css
canonical_preview: /design-system
---

# Civica Design System

## Overview

Civica is set in the Swiss tradition: one grotesque, a near-white page, ink, thin lines, and a grid. The page is neutral so that color can belong to data. Corners are square and nothing casts a shadow. The owner chose this direction on 2026-12-25 (APR-D181 in `plan/DECISIONS.md`).

Everything exists once, and each layer uses only the one before it: tokens, components, chart kit, pages. A page contains no color, size, spacing, easing, or chart drawing of its own.

This file holds the rules that apply everywhere. What each part is for, when to use it, what it takes, and how every state looks is on `/design-system`, which is drawn from the parts themselves.

## Working with it

1. Look on `/design-system` for the part. Its rule says when to use it and what to use instead.
2. If a part lacks a state, add it to that part. If nothing fits, add a token, a component, or a chart form first.
3. Register it: an entry in `src/app/design-system/registry/`, with every state as an example. Then run `npm run generate:design-system`, which reads its properties from its types.
4. Use it on the page.

Both gates run in every build:

| Command | Fails on |
| --- | --- |
| `npm run validate:design-tokens` | A token, animation, or class that nothing defines or nothing uses. A raw color, space, border, time, layer, or font, in CSS, a `style`, or the type of an SVG label, and a token multiplied into a new type size or space. A shadow, a rounded corner, or capitals by CSS. A page stylesheet that sets a size of its own. A breakpoint that is not listed below. |
| `npm run validate:design-system` | A shared component that `/design-system` does not show. A drawing made from data outside `src/components/charts`: SVG marks placed by a value, a canvas, or a box sized in percent, by a multiple, or by `flexGrow`. A hand-made control, table, dialog, or tab list, an element given the role of one, or a bare button. A class or a block of CSS that repeats a shared one. Properties on `/design-system` that no longer match the source. |

What predates a rule is counted per file in `scripts/design-token-baseline.json` and `scripts/design-system-baseline.json`. Those counts only go down: fix some, then run the command with `-- --update-baseline`. `-- --list=<rule>` prints what is left. The few exceptions stand in `src/lib/design/system-gate.ts`, each with its reason.

Four things still need a reviewer's eye: a class name that reaches `className` through a variable, a bar whose number goes to CSS as a custom property, a one-line text field written as `<input>`, and a component copied under another name.

## Stylesheets

`src/app/globals.css` declares the layer order and imports what every page needs. A later layer beats an earlier one whatever the selector, so a component never has to out-specify the prose around it.

| Layer | Holds | Where |
| --- | --- | --- |
| `reset` | Tailwind's preflight, the only thing Tailwind is here for | `src/app/globals.css` |
| (none) | Fonts, tokens, keyframes | `src/app/styles/fonts.css`, `src/app/styles/tokens.css`, `src/app/styles/motion.css` |
| `base` | Element defaults, `.sr-only`, `.skip-link`, theme images | `src/app/styles/base.css` |
| `vendor` | Map library CSS | `src/components/factbook/maplibre.css`, `src/components/factbook/mapbox.css` |
| `shells` | Page grid, headings, plate, strips, prose, site chrome | `src/app/styles/shells.css`, `src/app/styles/chrome.css` |
| `primitives` | Controls, tables, facts, notes, what floats | `src/app/styles/controls.css`, `src/app/styles/data.css`, `src/app/styles/floating.css`, `src/app/styles/primitives.css` |
| `features` | One component | Beside the component, imported by it |
| `routes` | One route or route family | `src/app/styles/routes/`, imported by the page |
| `press` | What every control does while it is pressed. A new control joins its lists | `src/app/styles/press.css` |

Import a stylesheet where its classes are used, never in the root layout. If a unit test renders the component, import it from the page instead, because the test runner cannot load CSS. `npm run validate:css-usage -- --prune` deletes rules nothing uses.

## Color

Ink on a neutral page. No text sits on a saturated field, and no words are set in a data color: put a mark beside them. Color that carries data has a role, never a page's choice:

| Set | Means |
| --- | --- |
| `--class-*` | V-Dem Regimes of the World: maps, tiles, their keys, and the small mark beside a country's name |
| `--form-*` | Constitutional form as the CIA Factbook words it |
| `--branch-*` | Electorate, executive, legislative, judicial |
| `--system-*` | Families of electoral rules on a map |
| `--publisher-*` | A publisher, the same on every page, from `publisherColor()` in `src/lib/charts/palette.ts` |
| `--series-*` | Compared countries and other named things, in this order |
| `--party-*` | Parties without a recorded color, largest first |
| `--seq-*` | How much, least to most; the two `--seq-tint-*` only in lined cells that print their number |
| `--below-*`, `--reference`, `--above-*` | Around a named value; neither side is the good one |
| `--here` | The one country, party, or point the figure is about |
| `--mark`, `--mark-soft`, `--interval`, `--land`, `--nodata`, `--nodata-line` | No identity, context, interval, plain land, nothing to show |
| `--status-*`, `--source-*` | State of a system, a form, or a source, never of a country |

No color is a verdict. Classes and forms are names of similar weight, in no order, and never run from green to red. `src/lib/charts/palette.test.ts` measures every set in both themes: 3:1 against the page for the color or for the edge the kit draws around a pale one (`needsEdge`), separation for color-blind readers, readable labels on fills. On a dark page a mark that is nearly black, such as a party’s own color, is lifted whole to a lighter tone of its hue; an outline around black would read as an empty seat. Every color has a dark value unless it lies on a picture or a map. Mix colors `in oklab`.

## Type

One family, Civica Grotesk, inherited from `body`; no rule sets a family. `--font-code` is for literal code only. Large type is set tighter, labels are in sentence case, aligned numbers use `tabular-nums`. The face has no italic, so emphasis is slanted by the browser.

## Layout

Every page sits on one grid: `--page` wide with `--margin` at each side, so its left edge meets the header and the footer. Running text keeps `--width-text`; tables and figures may use the whole grid.

### Picking the layout

| Page type | Use | Examples |
| --- | --- | --- |
| Browse, tool, landing | `<PageHeader>`, then `.page` or `<EditorialPage width="full">` | `/elections`, `/parties`, `/compare` |
| Document with sections | `<MethodologyLayout header facts items>`: the title over the page, contents on the left, text on the right | `/methodology/*`, `/privacy`, `/about`, `/api-docs`, `/blog/[slug]` |
| One form | `<PageHeader>`, then `.form-page`: the form, and what to know beside it (`src/app/styles/routes/forms.css`) | `/contact`, `/report-data-issue` |
| Long page read by section | `<PageHeader>` and `<SectionNav>` | `/glossary`, `/design-system/*` |
| Country page | `<CountryMasthead>` (the band, then class, figures, and the small map), `<CountryTabBar>` (docked: the country's name and its three pages always in sight, then the sections of the first page, which alone slide; two lines of one strip below 960px. No country's name breaks inside a word: it takes two lines at a space, and on a phone a page's name turns first to make room), then `.page`. The first page: `<AnswerStrip>` (who governs, last change at the top, who controls the legislature, next election), the record, then one `<CountrySection>` for each entry of `COUNTRY_SECTIONS` | `/country/[slug]` and its tabs |
| Only prose | `<EditorialPage>` | |

- A long document shows what each section says and folds the rest: `fold` on `<MarkdownContent>`, `<ReadOn>` in a page, `<Disclosure>` for one item of a list. Every word stays in the page, a link into a fold opens it, and nothing a reader must know (a limit, a disclosure, a state) is folded away.
- The two highest posts are always read head of state first, then head of government: answers, cards, charts, tables and downloaded files. The rule is `src/lib/country/post-order.ts`; a chart that would sort by date takes `order="given"`. One person in both posts is shown once.
- A country’s pages do not repeat each other. The first says who governs and what each publisher measures over the years. The "Among all states" tab says where the country stands among all others and what Civica holds on it. A section that moves keeps its id on a link to its new place (`MOVED` in the data page).
- Nothing goes above a page title but breadcrumbs, and nothing goes behind it. The one exception is the band of a country page, below.
- The header scrolls away with the page and returns when the reader scrolls up; a jump the site makes does not bring it back. One strip at most is docked, at `--header-inset`, under the header. A page that docks another bar, or a strip of another height, sets `--docked-strip-height` in `base.css`. `--docked-bar-height` is the two together, and everything docked below them, anchors and Tab clear it. On a phone no third bar stands while the header shows. On a wider page a country's strip carries the mark that leads home while the header is away.
- Contents that stand beside a long text or its sections come back on a phone as a `<PlaceBar>`: the name of the place, and a sheet of the others.
- The home page on a phone: each of the four countries is its name and class until tapped, and the six places to go wait under one button (`<Unfold when="phone">`). Both are folded by CSS from the first paint and open without scripts.
- Breakpoints are 480, 640, 768, 960, 1200, and 1280px, or the 1px complement. Use a container query when the switch depends on the component.
- Large type steps down on a phone by itself. Controls a finger uses are at least 44px.

### The band of a country page

`<CountryBand>`, through `<CountryMasthead>`, only at the top of a country's pages. It is as wide as the window, `--band-height` high (`--band-height-phone` on a phone), and near black in both themes: it carries `data-theme="dark"`, so what stands on it takes the dark values. It holds the breadcrumbs, a line that says what the picture is, and the name, very large.

The picture behind the name is data, never art:

| On record | Picture |
| --- | --- |
| Seats of the lower or only chamber | One dot a seat, in the colors and order of its `SeatChart` (`headerArt()` in `src/lib/country/header-art.ts`) |
| Seats vacant, unknown, withheld, or not voted on | Gray (`--band-nodata`). Where a part was voted on, or a tenth of a colored arc is gray, it is shown end to end, so no crop can hide the gray. So is a chamber of 12 seats or fewer, so every seat can be counted |
| No number of seats | The country's whole outline, gray, at the right margin and no larger than `--band-outline-unit` a map unit |
| No shape on the map either | The plain band |

The name is white and reads 3:1 or better over any color: the picture is dimmed by `--band-dim` behind its whole box and to its left, never by an outline or shadow on the letters. The dimming thins out over `--band-fade` above the name and to its right, so light falls from bright at the upper right to dim at the lower left and no edge cuts through a dot. Dots are never dimmed one by one: a party in two shades would read as two parties. A party color darker than `--band-dark-mark` is lifted as on any dark page. The seats appear once, along the arc, within a second, by CSS alone; with reduced motion nothing moves. In print the name is in ink and the picture is left out.

### Photographs

`<PhotoPlate>` shows a real photograph, from a checked record (`src/lib/country/parliament-photos.json`). Real photographs only, of the thing the section is about: never as decoration, never behind words, never recolored or retouched. Under it one line: what and where, a few plain words where the picture is not simply where parliament meets today, the author, the licence as a link, and the file on Wikimedia Commons. It is shown whole, in its own shape, no wider than running text (`--width-text`), with its size reserved and its line of credit at `--text-14`. In a country section it follows the figure closely, and on a wide page stands in the drawing’s column, past the words beside it. A place without a photograph shows nothing in its stead.

### Alternative text

Every image is either meaningful (a descriptive `alt`) or decorative (`alt=""`; an inline icon adds `aria-hidden="true"` and `focusable="false"`). `npm run validate:alt-text-policy` enforces this.

- **Flags and portraits** are decorative while the name stands beside them. `<CountryFlag decorative={false}>` is only for a flag alone.
- **Charts and maps** have a name, and a table that says everything drawn. A drawing whose shapes are links for a pointer is hidden, with an `.sr-only` image beside it that describes it.
- **Photographs** say in their `alt` what is seen.
- **Plates and blog figures** are decorative, described once by the caption on show. A plate always says "Editorial illustration, AI-assisted, non-documentary" and links to `/licensing#imagery`.
- **Organization marks** are meaningful only when nothing names them.

## Shape, motion, layers

- **Shape**: square corners and `--hair` lines. A floating surface has a line of ink around it. Only a mark that stands for a point is round.
- **Motion**: words, numbers, and axes are readable from the first frame and never move. A figure draws once, in about a second, and is complete without scripts, in print, and in a saved page. Things that arrive use `--ease-out`; things that travel or are drawn use `--ease-in-out`. The keyframes in `src/app/styles/motion.css` are the only ones. With reduced motion nothing travels.
- **Contrast themes** (`forced-colors`) take away every background and shadow. A data mark painted as a background sets `forced-color-adjust: none`, and what is chosen or current is said again with `Highlight` or a border.
- **Theme**: the inline script from `src/lib/theme.ts` stamps `data-theme` before anything is drawn. What differs by theme is switched in CSS (`.theme-light-only`, `.theme-dark-only`), never chosen in a first render. The dark values and every rule that adjusts for them stand in `@media screen`: a printed page takes the light theme, whichever the reader chose.

## Behind the components

Contracts that a part's entry on `/design-system` does not show:

- **Sources**: every value shows where it comes from. A figure chosen between publishers is a `SourceCard`; a page with numbered notes uses `SourceMark` and `createSourceNotes` (`src/lib/provenance/source-notes.ts`), cited in the page's own body and listed once at its foot; other pages use `SourceDot`. Clicking, hovering, or focusing a `SourceMark` or publisher name in `SourceLine` opens its source card in place (a `Sheet` on a phone) with edition, import date, licence, publisher link, and a "See all sources" link that offers a way back; without scripts it stays an anchor link. Never print a code, a field key, or the resolver's own wording: `src/lib/factbook/reconcile/reader-language.ts` is the one map from codes to words. One page prints field keys on purpose: `/methodology/provenance-coverage` documents the database, so each key stands there under the name of its fact.
- **Notes and explanations (`InfoNote`)**: keep what changes how a number is read visible and short (the figure, its unit, its year, who published it, missing years, a broken line, a forecast, a clipped axis). Put how something was calculated, definitions, edition and import dates, how to read an unusual mark, method links, and footnote text one press away behind `InfoNote` (and `ChartFigure`'s `about` prop). Delete text that repeats what the chart or title already says. `InfoNote` opens the shared `Popover` (a `Sheet` on a phone), falls back to a `Disclosure` without scripts, and prints in full on paper.
- **A number that is not the publisher's own** carries `ValueOriginNote`, registered in `src/lib/provenance/publisher-attribution-registry.ts` and enforced by `npm run validate:publisher-attribution`.
- **Source dots and the keyboard**: `src/components/SourceDotNavigation.tsx`, mounted once, makes each table, section, or aside one tab stop with arrow keys inside. Put `data-source-dot-group` on each card of a long list.
- **Absence**: `DataValueState` says which kind of absence it is. Never a dash, a blank, or a zero. An outage is a `Notice`, never an `EmptyState`.
- **Over the page**: `Popover`, `Sheet`, and `Tooltip` take their place from `src/lib/ui/placement.ts`. An element marked `data-close` closes the card or sheet it is in. `Sheet` is the only modal.
- **Color by value**: a chart that draws one mark for each country colors it through the helpers in `src/lib/charts/palette.ts`. A measure that runs one way takes the sequential ramp (`--seq-1` to `--seq-5`). A measure where zero means something to a reader, such as growth or inflation, takes the two-hue ramp (`--below-2` to `--above-2`), which leaves the neutral quickly and reaches its strongest color at the 90th percentile of the distance from zero. Every step is 3:1 against the page, and neither end means good or bad, so publishers’ governance scales always take the sequential ramp. Where regions add something, `By value | By continent` switches to the `--region-*` colors, and dots, bars, and legend change together. The country being read stays `--here`.
- **Dates and numbers**: `formatPublicDate` and `formatPublicNumber` in `src/lib/i18n/presentation.ts`. Dates are UTC, and clock times say so.
- **Color in charts**: a country chart is never black and grey. Amounts take `CHART_AMOUNT`, publishers `publisherColor()`, branches `BRANCH_COLORS`, parties their slot, and the country being read `CHART_SELECTED`. Ink is for words, rules, and majority lines.
- **Parts no page uses yet** are listed under `waiting` in `scripts/dead-code-baseline.json` with the page they are for.
- **Country search**: always `CountrySearchCombobox`, with `directoryScope="sovereign"` where only sovereign states belong. On a map or a chart `onSelect` shows the choice in place; over a long table of countries it is `findCountry` on `DataTable`. A `Select` of countries only filters among other filters, or stands in a form that works without scripts.
- **The header's links** live in `src/components/exploreNavItems.ts`, `src/components/indexNavItems.ts`, `src/components/methodologyNavItems.ts`, and `src/components/editorialNavItems.ts`, read by the wide bar and the phone menu alike.
- **The almanac**: `src/lib/almanac/build.ts` puts every stored value in exactly one row, and `src/lib/almanac/plan.ts` says which subject a heading goes under.
- **A publisher’s scale** keeps the publisher’s own numbers and is drawn over its full range. In `MeasureRows` and `IntervalCurve`, Freedom House’s ratings stand beside measures where higher is freer, so `fromHigh` draws them from 14 to 2. Every other chart runs from the publisher’s low number and says in words what it means.
- **Charts**: import from `@/components/charts` or one of its families, which load their own styles. The headline states the finding, and the source stands with the figure.
- **Drawn before the kit**: the files under `chart-outside-kit` in `scripts/design-system-baseline.json`. They give way to the kit as each page is rebuilt.

## Do and don't

- Do write one finding as the headline of a chart.
- Do keep the Atlas primary, and label Index and Pulse as beta research.
- Don't put a label above a title, number sections that are not a sequence, or set capitals.
- Don't give a class color another meaning beside it.
- Keep the publisher and the year visible; put edition details, licences, definitions, and calculations one press away.
