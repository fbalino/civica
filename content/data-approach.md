<!--
  Phase 5 (content templating, runtime) — 2026-05-06: this file is now
  the source of truth for /methodology/approach. The TSX shell at
  src/app/(reader)/methodology/approach/page.tsx wraps it via
  <MarkdownContent>. Edit prose HERE; the TSX no longer holds it.

  Substitution markers:
    {{stats.X | "fallback"}}    live counters from getSiteStats() with
                                soft-fail; the fallback is the prose
                                that ships when DATABASE_URL is unset
    {{state.X}}                 typed config from site-state.ts
    {{ctx.X}}                   pre-computed helpers (joined lists,
                                conjunction-aware prose) materialised
                                by the TSX shell

  Heading anchors are explicit via the `{#anchor-id}` token —
  see src/lib/content/markdown/remark-civica-anchors.ts. The ids
  match the TSX shell's SIDEBAR_ITEMS so the left-rail nav keeps
  working without coupling slugs to heading prose.

  Validate with: npm run validate:content-templates
-->

## The problem with single-source reference works {#problem}

Public country-data sites generally republish a single upstream source — usually the CIA World Factbook, sometimes Wikipedia infoboxes, occasionally the World Bank. This works until the source has a problem.

The CIA World Factbook was sunset on February 4, 2026. Its last vintage is frozen at January 2026 — a useful reference, but it stops getting updates. Wikipedia infoboxes are crowdsourced and frequently stale; one country's population on Wikipedia might be from 2014 even though a 2024 measurement is available elsewhere. The World Bank publishes excellent data but only for the indicators in its World Development Indicators basket, and only on its quarterly release cycle.

Worse, single-source sites tend to hide the limitation. When the source goes stale, the staleness propagates silently. When two reasonable people would draw on different sources, the choice gets made invisibly. When sources disagree, the disagreement gets buried.

Civica's approach is to integrate multiple official and established publishers, expose the disagreements, and document the rules.

## Multi-source reconciliation {#multi-source}

Civica integrates {{stats.activeSources | "multiple"}} source orchestrators — one per upstream publisher — into a single canonical data layer. Currently:

- **Frozen archive:** CIA World Factbook (final January 2026 vintage, public domain).
- **Tier-1 publishers ({{ctx.tier1ShippedCount}}):** {{ctx.tier1ShippedShortNamesProse}}.
- **Governance-specialist sources:** V-Dem (Varieties of Democracy).
- **Knowledge spine:** Wikidata.
- **National statistics offices:** rolling out in waves — {{ctx.nsoActiveNamesProse}} in the first in-progress wave of {{ctx.nsoActiveCount}}.

Each source has a dedicated sync orchestrator on a documented schedule: quarterly for most Tier-1 publishers (twice a year for IMF WEO, annually for ILO), monthly or quarterly for national statistics offices, annually each July for country classifications, and daily for legislative bills, CIA cabinets, and the Pulse event pipeline. A configured schedule does not prove every run succeeded; reader surfaces show the most recent completed computation. Fact-oriented syncs write rows into a single table (`country_facts`), keeping the available source, observation date, license, fact key, and measurement-or-forecast metadata on each row.

For generated counts of facts, fact keys, and multi-sourced depth, see [fact provenance coverage](/methodology/provenance-coverage); for freshness across the nine Atlas domains, see [source coverage by domain](/methodology/source-coverage).

## What happens when sources disagree {#disagree}

When two publishers report different numbers for the same country and fact, Civica runs six fixed rules in order and keeps every unchosen figure visible beside the result.

### How the rules handle ties, forecasts, and disputes {#disagree-rules}

**Freshness for fast-changing numbers.** For quantitative facts such as population, GDP, inflation, or unemployment, the most recent measurement from an allow-listed source wins. Slow-changing identity and categorical facts keep CIA World Factbook wording unless CIA is empty or a human reviewer resolves a dispute.

**Tiebreaks and editorial tags.** On equal measurement dates, the resolver breaks ties deterministically: a country's own national statistical office comes first, then primary producers (and UN Data for UN demographic series) ahead of republishers, compilations, Wikidata, and the archived CIA Factbook. Editorial domain tags (`civicaRole`) are stored and displayed for context — they are not a resolver input.

**Forecasts vs measurements.** The IMF World Economic Outlook publishes both historical measurements and forward projections, and the ILO publishes nowcasts extending past the current year. Civica tags rows as `measured` or `projected`. Whenever a measured row exists, a forecast cannot win canonical; forecasts win only when no measurement exists.

**Scoped authorities.** When different publishers cover different scopes — for example, Eurostat for European Union public debt, OECD for OECD members, and the IMF globally — Civica preserves every observation and labels its scope so readers can inspect them side by side.

**Disputes.** When a fresher source differs from the prior figure by more than a per-fact plausibility threshold, the resolver opens a dispute record for human review rather than silently swapping values. This catches unit mistakes (such as a factor-of-ten error) and genuine definitional splits (such as central-government versus general-government debt).

## What you see on reader pages {#reader-pages}

On supported resolver-backed rows in the country factbook, the figure itself opens a source card. Compact summaries such as homepage cards and Atlas hover cards do not yet carry that control for each value. Where a figure has a card, point at it, tap it, or press Enter and you can see:

- **The canonical pick.** Which source the resolver chose, the value, its date, and one sentence on why.
- **Every alternate source.** Every other publisher that has a value for this country and indicator, with its value and date. Edition and terms are under "Every step".
- **The gap.** How far apart the figures printed for the same year are. Two dots after a figure mean there is one.
- **Who made the figure.** Records that repeat one producer are joined, so they never look like separate support. Forecasts have their own shape.
- **Source marks.** A filled square is a source that is still updated; an open one is a fixed edition such as the CIA Factbook archive.
- **A dispute marker** when sources materially disagree on the value.

For multi-year series in the country Almanac (such as inflation, public debt, GDP, unemployment, trade, and military expenditure), the reconciled figure leads the row with its publisher and year, and the CIA World Factbook's figure and year-by-year run appear beneath it so historical context stays intact.

<!-- PUBLIC_CLAIM: methodology.provenance-coverage -->
**Measured compact-surface coverage.** Across the {{ctx.provenanceCoverageTotal}} distinct compact rendering contracts registered for the homepage, Atlas, rankings, and embeds, {{ctx.provenanceCoverageComplete}} ({{ctx.provenanceCoveragePercent}}%) currently expose source, date or vintage, and rights context on the compact surface itself. Machine-readable source and rights metadata count for the space-constrained fixed embeds. Complete today: {{ctx.provenanceCoverageCompleteLabels}}. Named exceptions: {{ctx.provenanceCoverageExceptions}}.

This is **renderer-class coverage**, not a percentage of Civica's database rows or published facts. It prevents compact UI patterns from disappearing inside a site-wide average.

**Dataset-wide provenance coverage is measured separately.** The generated [fact provenance coverage report](/methodology/provenance-coverage) counts active country/fact-key groups, source-linked facts, single-source facts, facts with two or more claim-level producing families, unresolved disputes, stale live rows, and coverage by country and fact key. Republishers share the family of the upstream producer; projections do not corroborate measurements; compilations and unknown lineage fail closed. The provenance report is published at `/api/provenance-coverage`, and the complete fact-key policy and lineage audit is published at `/api/reconciliation-audit`.

## What "BETA" means here {#beta}

Civica's own methodologies — reconciliation rules, the archived {{state.civicaIndex.dimensionCount}}-dimension Civica Index, and Civica Pulse (whose {{state.pulse.backtest.cases.length}} historical smoke-test cases predate the current classifier) — keep a BETA label until external review. External standards Civica cites (V-Dem, World Bank classifications, Bjørnskov-Rode / CGV) keep their publisher's standing. See [What "BETA" means](/methodology#beta-meaning) for the full distinction.

## What's still rolling out {#rolling-out}

The {{ctx.tier1ShippedCount}} Tier-1 multilateral publishers, the {{ctx.nsoActiveCount}} active Wave-1 national statistics offices, and the [reconciliation specification](/country/methodology/reconciliation) are live. Several gaps remain while external review is pending:

- **Single-sourced fact keys.** {{stats.singleSourcedFactKeys | "Many"}} of {{stats.distinctFactKeys | "many"}} declared fact keys currently have only one publisher. Those rows still show source provenance, but they have no alternate source to compare until additional publishers or national offices cover them.
- **Unpublished working records.** Civica holds {{state.adoptedResolutionCount}}+ internal methodology resolution documents behind specific implementation decisions. A curated subset may be published in a later release.

## Where to dig deeper {#dig-deeper}

- Full reconciliation specification: [/country/methodology/reconciliation](/country/methodology/reconciliation)
- Fact provenance coverage: [/methodology/provenance-coverage](/methodology/provenance-coverage)
- Source coverage by domain: [/methodology/source-coverage](/methodology/source-coverage)
- Civica Conditions codebook: [/civica-conditions/methodology](/civica-conditions/methodology)
- Civica Index methodology: [/civica-index/methodology](/civica-index/methodology)
- Civica Pulse methodology: [/civica-index/methodology/pulse](/civica-index/methodology/pulse)
- Peer grouping: [/civica-index/methodology/peer-grouping](/civica-index/methodology/peer-grouping)
- Data sources and terms: [/about#sources](/about#sources)
- API documentation: [/api-docs](/api-docs)

## Get in touch {#contact}

To report a wrong figure or record, use the [data issue form](/report-data-issue). For methodology questions or external review, use the [contact page](/contact).
