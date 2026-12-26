# What the site says about a fact

Read this before you show a fact on a page or in a file, name a publisher, write
reader prose, or touch licensing.

## One fact, one reading

Each of these has one function. Every page, list and export reads it, so two
pages can never disagree.

| Question | Use | Detail |
|---|---|---|
| When does a country vote next? | `getElectionOutlooks`, `src/lib/db/queries-election-outlook.ts` | The rule is in `src/lib/country/elections.ts`. Home, the country page and its data tab, `/elections` and `/compare` read this and nothing else. |
| Which past votes stand? | `getQualifiedElections` | It leaves out votes the Factbook contradicts and nothing else supports (`contradictedVotes`, `src/lib/elections/contradicted.ts`). Who cast a vote follows the rule of its own day; `src/lib/elections/votes-in-bodies.ts` holds the few no source settles. |
| Who holds office, in a page part or a file? | `readOfficeholders`, `src/lib/country/officeholders.ts` | A route gets them only through `src/lib/db/queries-officeholders.ts`, so no file states a name, party, title or first day its page rejects. |
| Who holds the two top posts? | `topPosts`, `src/lib/country/top-posts.ts` | It also names whom the Factbook lists instead. `lapsedPosts` names those whose term is over: they appear in no list of people in office. A list of stored rows takes each first day from `startInPost` (same file). `readOfficeholders` is built on `topPosts`. |
| Which names are refuted? | `withoutRefuted`, `src/lib/country/leaders.ts` | A name the CIA list refutes is printed nowhere. A list of stored rows goes through `underGivenNames` (`src/lib/country/top-posts.ts`). |
| The party of someone in a top post | `withBelievedParties`, `src/lib/country/party-on-record.ts` | It gives none where the Factbook's election result or a later membership says otherwise. |
| How a chamber is elected | `systemOfVote` and `systemLabel`, `src/lib/elections/system-names.ts` | Where IPU's kind does not fit its family, only the family is named. |
| Who controls a legislature? | `whoControls`, `src/lib/country/chamber-answer.ts` | Seats no publisher signs are withheld with one sentence. The result of a partial or overtaken vote is told in the past with its date. Nobody is "short of a majority" while unreported seats could make one. |
| Text that changes with the day alone | `readingOn`, `src/lib/platform/page-clock.ts` | Put it there, or the nightly job will not rebuild the page when the day comes. |
| A corrected place name | `readerName`, `src/lib/jurisdictions/reader-names.ts` | The one list of corrections. In SQL use `readerNameColumn`, `src/lib/db/reader-name.ts`. |
| A date | `formatPublicDate` (`src/lib/i18n/presentation.ts`) or `writtenDate` (`src/lib/country/dates.ts`) | Written "October 28, 2029". |

## Publisher figures

- A number beside a publisher's name or a `SourceDot` is that publisher's figure,
  on its scale. A converted or rescaled number is Civica's. A number Civica
  worked out carries `ValueOriginNote` with "Civica calculation"
  (`src/lib/provenance/publisher-attribution-registry.ts`,
  `validate:publisher-attribution`).
- No grades, no verdicts, no red-to-green.

## Rights

- `src/lib/rights/manifest.ts` and `src/lib/claims/reuse-rights.ts` decide what
  may be reused. They feed `/api/rights-manifest` and `/licensing#rights-manifest`.
- A source whose terms are pending is never exported in bulk.
- The repository is public but not open source: `LICENSE` reserves all rights and
  `NOTICE` records the limits.
- After a licensing edit run `validate:rights-manifest` and
  `validate:rights-claims`.

## Reader prose

- The text of `/about` and the `/methodology` pages lives in `content/*.md`.
- Live values there use `{{stats.* | "fallback"}}` or `{{state.*}}`, which fall
  back instead of failing. Headings carry `{#anchor-id}`
  (`validate:content-templates`).
- Register a live number that pages claim in
  `src/lib/claims/public-numeric-claims.ts` (`validate:numeric-claims`).
- Some of these files are under Index change control: see
  `docs/agent-context/checks.md`.
