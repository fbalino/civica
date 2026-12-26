<!--
  Prose source of truth for /methodology/approach. The TSX shell at
  src/app/(reader)/methodology/approach/page.tsx renders it in slices and
  sets the worked example's table and six steps before {#disagree-rules};
  the example's records live in
  src/lib/factbook/reconcile/approach-example.ts.

  Substitution markers:
    {{stats.X | "fallback"}}    live counters from getSiteStats() with
                                soft-fail; the fallback is the prose
                                that ships when DATABASE_URL is unset
    {{state.X}}                 typed config from site-state.ts
    {{ctx.X}}                   pre-computed helpers (joined lists,
                                conjunction-aware prose) materialised
                                by the TSX shell

  Heading anchors are explicit via the `{#anchor-id}` token. The ids match
  the TSX shell's SIDEBAR_ITEMS.

  Validate with: npm run validate:content-templates
-->

## Why we compare several sources {#problem}

A reference built on one source inherits that source's limits. The CIA closed the World Factbook on February 4, 2026, and its last edition, from January 2026, is still useful although it no longer receives updates. A current source also measures only what it chooses to measure, and its readers cannot see where another publisher reports something different. We therefore read several official and established publishers, show where they disagree, and write down the rules we use to choose among them.

## Where the figures come from {#multi-source}

Country facts currently come from {{stats.activeSources | "multiple"}} active sources:

- **A fixed archive:** the CIA World Factbook, final January 2026 edition, in the public domain.
- **International publishers ({{ctx.tier1ShippedCount}}):** {{ctx.tier1ShippedShortNamesProse}}.
- **A governance specialist:** V-Dem (Varieties of Democracy), a research project that measures democracy.
- **Wikidata,** which supplies country identities and current office holders.
- **National statistics offices,** added in stages. So far there are {{ctx.nsoActiveCount}}: {{ctx.nsoActiveNamesProse}}.

Each source is read on its own schedule: quarterly for most international publishers, twice a year for the IMF's World Economic Outlook, yearly for the International Labour Organization, each July for country classifications, monthly or quarterly for national statistics offices, and daily for legislative bills, CIA cabinet listings and most of the feeds behind the Pulse event log. Grouping and classifying those reports is run separately and has been paused since December 13, 2026. The [list of sources](/about#sources) is longer, because it also names sources of other material, such as parliaments, news services and constitution texts. A schedule does not guarantee that a run succeeded, so pages show the most recent completed result. We keep each fact's provenance, meaning its source, date and license and whether it was measured or forecast, wherever the source supplies them. The [fact provenance report](/methodology/provenance-coverage) counts how many sources cover each fact, and [source coverage](/methodology/source-coverage) shows how recent each subject is.

## How one figure is chosen {#disagree}

Choosing among publishers is called reconciliation. It follows six fixed steps and uses no language model, so anyone holding the same records should reach the same answer. Argentina's population is a useful case, because its five records differ in more than one way. They are shown as kept with the {{state.reconciliation.firstVintage}} release, our first frozen set of figures, so the country page may show newer ones today.

## What the six steps leave to a person {#disagree-rules}

Some disagreements should not be settled by rule. A figure that would replace the one the rules currently prefer is first compared with it. If the two differ by more than a set margin, we keep the one we had and open a dispute for review, because a jump that large is often a unit error or a change of definition, such as central-government debt in place of general-government debt. Facts that rarely change, such as official names or land area, keep the Factbook's wording until a reviewer approves a change. Where publishers cover different scopes, for example Eurostat the European Union, the OECD its members and the IMF the whole world, we keep every figure and label its scope. The [reconciliation method](/country/methodology/reconciliation) gives each rule and margin.

## What you see on a country page {#reader-pages}

Where Civica has compared publishers, the figure itself opens a source card when you point at it, tap it or press Enter. The card says which record was chosen and why, lists every other publisher's value and year, shows how far apart the figures for the same year are, marks a dispute when sources materially disagree, and keeps each edition and its terms under "Every step". Records that only repeat one producer are joined so that they never look like independent support, and forecasts are drawn with a different mark. A filled square marks a source that is still updated and an open square a fixed edition. Two dots after a figure mean that publishers differ for the same year. In long series, such as inflation or public debt, the chosen figure leads the row and the Factbook's year-by-year run stays beneath it. Not every fact has a card yet, and small summaries such as homepage cards and map pop-ups do not offer one for each value.

### What the small summaries show {#compact-coverage}

<!-- PUBLIC_CLAIM: methodology.provenance-coverage -->
We track {{ctx.provenanceCoverageTotal}} kinds of small summary on the homepage, atlas, rankings and embeds, and ask whether each one shows the source, the date or edition, and the reuse terms in the summary itself. {{ctx.provenanceCoverageComplete}} of them ({{ctx.provenanceCoveragePercent}}%) do. Fixed-size embeds have no room for text, so machine-readable source and rights tags count for them. Complete today: {{ctx.provenanceCoverageCompleteLabels}}. Exceptions: {{ctx.provenanceCoverageExceptions}}.

This is renderer-class coverage, a count of kinds of display, and says nothing about what share of facts have a source. That is measured separately in the [fact provenance report](/methodology/provenance-coverage), where a republisher counts as the same source as its producer, a forecast never confirms a measurement, and a compilation or a record of unknown origin confirms nothing. The same report is available at `/api/provenance-coverage`, and the rules for every fact at `/api/reconciliation-audit`.

## Why some methods are marked Beta {#beta}

Beta marks a method of our own that no outside expert has reviewed. It covers the reconciliation rules, the Power and Transfer Ledger prototype, the archived {{state.civicaIndex.dimensionCount}}-dimension Civica Index and Civica Pulse, whose {{state.pulse.backtest.cases.length}} historical test cases were run on an earlier classifier. Classifications that we cite from others, such as those of V-Dem, the World Bank and Bjørnskov-Rode / CGV (a typology of political regimes), keep their publisher's standing. The methodology page explains [what Beta means](/methodology#beta-meaning).

## What is still missing {#rolling-out}

- **Facts with one publisher.** {{stats.singleSourcedFactKeys | "Many"}} of {{stats.distinctFactKeys | "many"}} kinds of fact we define currently have only one publisher. Their source is still shown, but there is nothing to compare it against until another publisher or national office covers them.
- **Unpublished working documents.** More than {{state.adoptedResolutionCount}} documents behind particular decisions are not yet public. We may release a selection later.
- **Outside review.** The methods have not been reviewed independently.

## Read further {#dig-deeper}

- [Reconciliation method](/country/methodology/reconciliation)
- [Civica Index methodology](/civica-index/methodology)
- [Civica Conditions codebook](/civica-conditions/methodology)
- [Civica Pulse methodology](/civica-index/methodology/pulse)
- [Peer grouping](/civica-index/methodology/peer-grouping)
- [Data sources and terms](/about#sources)
- [API documentation](/api-docs)

## Report a mistake {#contact}

Use the [data issue form](/report-data-issue) for a wrong figure or record, and the [contact page](/contact) for questions about method or an offer to review it.
