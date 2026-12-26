# APR-D181: Index change-control note for the Swiss design

Change record: `apr-d181-swiss-design-2026-12-25`. Decision: APR-D181 in
`plan/DECISIONS.md`.

The record compares today's files with the last record
(`perf-chip-classes-2026-10-15`), so it also takes in changes that reached
`main` after that record without one of their own. They are listed apart below.

No weight, model, normalization, missingness rule, uncertainty rule, frozen
release, or stored score changed. No methodology rule changed.

## Changed on `main` before this work, never recorded

- **Input mapping:** `src/lib/ci/history-adapters.ts` reads the code `XKX`,
  which publishers use for Kosovo, as Civica's `XKS`. A later import of
  indicator history can therefore hold Kosovo rows that an earlier one dropped.
  The Index scores do not read this history.
- **Input register:** `src/lib/data/production-adapter-registry.ts` names the
  shared import runner beside 17 Factbook adapters.
- **Query clean-up:** `src/lib/db/queries-peer-grouping.ts` lost a filter
  nothing called, and `src/lib/db/queries.ts` lost two unused Index readers
  (`getGovTypeTrajectory`, `getCIMethodologyHistory`).
- **Presentation:** artwork and styling of the comparison page, the Governance
  Evidence page, and the country header.

## Inventory

- The Index readers moved from `src/lib/db/queries.ts` to
  `src/lib/db/queries-index.ts`, which takes its place in the inventory. The
  moved functions are the same code, except that two of them unwrap the
  database result through a shared helper. The other readers of the old file
  read no Index table and are no longer protected.
- Added: `src/lib/db/queries-governance-evidence-world.ts`, which reads every
  state's figures in the frozen evidence release, and
  `src/app/governance-evidence/[country]/page.tsx`.

## Input register

- **CIA World Leaders import** (`src/lib/data/production-adapter-registry.ts`): the cabinet import names a second file,
  `src/lib/factbook/listed-heads.ts`, which reads the heads of state and of
  government from the same pages. No Index source or import changed.
- **Wikidata officeholder import** (same file): it names two more files.
  `src/lib/factbook/party-membership.ts` says which of a leader's parties is
  the one of today, and `src/lib/factbook/person-label.ts` refuses an English
  label the rest of the item contradicts. No Index source or import changed.

## Queries

- `queries-scores.ts` takes a jurisdiction id only. Every caller already
  passed one. The rows it returns are the same.
- `queries-governance-evidence.ts` and `queries-pulse-v2.ts` give a place its
  corrected name. One name is corrected: the stored "The Dominican" reads
  "Dominican Republic", in the Governance Evidence file as well as on pages.
- `queries-peer-grouping.ts`, `queries-pulse-v2.ts`, and Pulse's
  `observability-live.ts` unwrap a raw database result through the same shared
  helper as the Index readers. The helper changes neither the SQL nor the rows.
- The Index, score, and history API routes import from the new modules. Their
  results are the same.

## API contract

`src/lib/api/contract/schemas.ts` and `examples.ts`: a country's chambers can
carry `partyComposition`, which says whether parties are shown and why not, and
`isRulingCoalition` is `true` or `null`, never `false`. Neither is an Index
field.

`src/lib/api/contract/registry.ts` says in its descriptions that
`/api/v1/countries/:code` names an officeholder only where the country's page
does, and that `/api/v1/elections` leaves out a vote whose day the CIA World
Factbook contradicts and nothing else supports. No schema and no score changed.

## Presentation

- `ScoresAndRankings.tsx`, `freshness-label.ts`, `GovernanceEvidenceTable.tsx`,
  the Governance Evidence pages, the Index status page, the methodology page,
  the PCA appendix, the comparison page, the Among all states tab, and the country
  header are set with the components and charts of the new design system.
- The second tab of a country, formerly "Civica Data", is now called "Among all
  states" in the tab strip, in its page title, and in its suggested citation.
  Its first section, which places the country on published scales, is titled
  "On published scales". The address and the section anchors are the same.
- In `publisher-scores.ts`, the scores API route, and `ScoresAndRankings.tsx`,
  the new tab name is a change to comments only.
- The Governance Evidence dashboard shows every state on each publisher's own
  scale, and each country has its own page. The retired embed links there.
- The Among all states tab has one subject: how a country compares with all others,
  and what Civica holds on it. It places the country among all states, measure
  by measure, with the publisher's own range as a band. It prints no rank and
  marks the medians as Civica's.
  - Four of its five governance lines read the frozen evidence release. The
    fifth is Freedom House's own score from 0 to 100 for the same year, which
    that release does not hold; it comes from the indicator history. The Human
    Development Index beside the Conditions figures comes from there too, for
    the newest year that is as good as complete.
  - The full evidence table and the two rows of the older frozen Index release
    stand in a fold. The figures in them are the same.
  - Government, legislature, leaders, and the series over the years are no
    longer repeated there. They are on the country's first page, and their old
    addresses lead to it.
  - The memberships section links to the Factbook's longer list in the Almanac.
- `GovernanceEvidenceTable.tsx` and `ScoresAndRankings.tsx` can show a numbered
  note that leads to the page's list of sources in place of the source dot. The
  Among all states tab uses it. Values, editions, and rights are the same.
- `FactbookHeaderStrip.tsx` prints, beside GDP, the year of the figure and
  whose dollars it counts. The units of area and life expectancy belong to the
  figure, so the mark for several sources stands after both.
- `FactbookHeaderStrip.tsx` no longer shows the painted picture of a country. Its
  header is a band drawn from data: the seats of the lower chamber where they are
  on record, otherwise the country's outline or nothing. A line on the band
  links to the Legislature section and names the source and date. The licensing
  page says that country pages show no picture. No Index figure appears there.
- On the comparison page and on a country's evidence page, a link to a country
  loads its target when a reader points at it, not when it comes into view.
- `methodology/page.tsx` and the Among all states tab carry a comment that states the
  page-cache rule. The cache period is the same.
- `RankingsMatrix.tsx` shows one measure at a time. For a country a reader
  looks up, it prints a place on that publisher's measure, "by Civica's count".
  The earlier table printed no place. No Index score appears there.
- `tiers.ts` and `dimension-colors.ts` name colors of the new palette. No page
  uses the tiers. `dimensionLabel`, which nothing called, is gone.
- `map-layers.ts` keeps the two publisher layers and their notes on gaps; their
  classes and colors come from the chart kit.
- `governance-evidence.ts` words one more uncertainty status: the publisher's
  file has no interval for this country.

## Changes of 2026-12-26, after the owner's review

- **Retired Index endpoints** (`src/app/api/v1/index/**`, six files, and their
  entries in `src/lib/api/contract/registry.ts`): each has answered 410 since
  August 1, 2026. The code behind that answer could no longer run, and one shared
  handler now gives it. The answer also allows other origins to read it and is
  never stored in a cache. `queries-index.ts` lost `getCIByGovernmentTypeDots`,
  which only one of them called. The frozen Index releases, their files, and the
  research archive are the same.
- **Pulse schedule** (`src/lib/pulse/v2/runtime-contract.ts`,
  `src/lib/data/production-adapter-registry.ts`,
  `src/lib/data/source-input-manifest.ts`): grouping reports and classifying them
  left the hosting provider's daily schedule, where neither could succeed. They
  are run by hand. Models, prompts, rules, and scores are the same.
- **Color** (`RankingsMatrix.tsx`): dots and bars take a color from their value,
  or from the continent when the reader asks. The ramps carry no judgment. No
  Index score appears there.
- **Words** (`compare/page.tsx`, the Governance Evidence pages and table,
  `map-layers.ts`, `RankingsMatrix.tsx`, the Index methodology page, the PCA
  appendix, `content/data-approach.md`, `content/methodology-pulse.md`): titles and
  explanations were rewritten, and statements that were no longer true were
  corrected. `quarantine-contract.ts` accepts the home page's new sentence that each
  measure stays on its publisher's own scale. No rule or limitation was dropped.
- **Notes behind a button** (the Among all states tab, the Governance Evidence
  pages, rankings): explanations of a figure open from an information button. The
  publisher, the year, and what changes the reading of a figure stay visible, and
  everything is shown in print and without scripts.
- **Reads** (the Among all states tab): the number of officeholders is counted in
  the database. The number is the same.

## Outside the inventory, but felt by protected files

- **Freedom House's two ratings, added** (`src/lib/governance-evidence/measures.ts`
  and the chart kit): the Governance Evidence charts and the comparison page
  draw this sum from 14 to 2, so that further right, or higher, is freer, as on
  the measures beside it. No number is converted.
  The sum now carries "Civica calculation" beside the publisher's name. The
  small evidence table still names it without that mark, which is a registered
  exception (F1).
- **Publisher attribution** (`publisher-attribution-registry.ts`): the entries
  follow the sections that moved or were removed, and the entry for the
  Governance Evidence figures says what the new mark covers.
- **Page rebuild** (`src/lib/platform/page-fingerprints.ts`): a change in the two
  live measures of any state rebuilds the country pages, which draw every state.
- **Database connection** (`src/lib/db/serverless.ts`, `src/lib/db/index.ts`):
  one server process sends at most four requests at a time and repeats a request
  only when the database refused it before running anything. The Index readers
  and the Index import use this connection. Their SQL and the values they read
  and write are the same.
- **Indicator history** (`src/lib/indicators/borrowed-years.ts`): the V-Dem
  Liberal Democracy Index leaves out the years in which Our World in Data gives
  a country another state's values, such as Sudan's for South Sudan until 2010.
  This reaches the country page, the Among all states tab, the comparison page, and
  the history download. The stored rows stay, and the Index scores do not read
  this history.

- **Order of the two highest posts** (`src/lib/country/post-order.ts`): answers,
  lists, and downloads read the head of state before the head of government. No
  Index source, import, or score reads this order.
- **Packages:** `node-html-parser` and three packages under it are updated for
  published security advisories. No Index input was imported again.

## Words

`content/data-approach.md` describes the source card as it now works.
`content/methodology-pca-appendix.md` names the chart that draws its figure. The
Index status page opens with a plain summary of the recorded result: no version
was recommended, and the reader test and the outside review have not been done.
`content/data-approach.md` and `content/methodology-pulse.md` each write one date
as the rest of the site does.

## Release and migration

No data migration. The change takes effect at the next deploy and page rebuild.
Rollback is a code revert.

## Verification

The unit tests cover the score rows (`scores-rankings-closure.test.ts`) and the
wording of the evidence release (`governance-evidence-copy.test.ts`). Of the
validations this record declares, all but one pass.

`validate:governance-evidence-review-packet` fails. The latest review packet,
2026-10-v7, holds the hashes of six code files that this work changed, and of
`package-lock.json`, which the package update changed. It passes again once a new
edition of the packet is published. Until then
`npm run validate:index-change-control:run` stops at that check.
