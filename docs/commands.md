# Commands

What to run and when. `package.json` keeps the commands in the same groups and
order. `npm run validate:doc-references` checks that every command named here
exists.

## Every day

| Command | Use it to |
| --- | --- |
| `npm run dev` | Start the site locally |
| `npm test` | Run the unit tests once |
| `npm run typecheck` | Check types |
| `npm run validate:lint` | Lint; fails on any new error |
| `npm run validate:design-tokens` | Find new hard-coded colors, sizes, times or layers, and tokens or CSS nothing uses |
| `npm run validate:design-system` | Find a part made twice, missing from `/design-system`, or a chart drawn outside the kit |
| `npm run generate:design-system` | Refresh the names and properties `/design-system` prints, after changing a component |
| `npm run validate:dead-code` | Find modules nothing reaches and exports nothing uses |
| `npm run docs:search -- "<query>"` | Search current documentation (`--history` includes archives; `--lex` for fast keywords) |
| `npm run docs:embed` | Build optional local QMD embeddings for meaning-based docs search (`-- --current-only` for current only) |
| `npm run docs:search:benchmark` | Measure docs-search retrieval quality and latency across QMD modes and `rg` |
| `npm run build:ci` | Run every gate and the production build without credentials |
| `npm run test:e2e` | Run the browser tests |

## Checks

Every `validate:*` command belongs to one of three lists. Print them with
`npm run audit:validators -- --list`.

- **Gates** run in the build or on each pull request.
- **Weekly** checks run offline and block nothing (ADR-2026-001). GitHub runs
  them every Monday; run them yourself with `npm run audit:validators`.
- **Need access** checks read the database (`:live`), the protected research
  inputs, or something else outside the repository.
  `src/lib/qa/validator-plan.ts` says what each one needs.

A new `validate:*` command joins the weekly list by itself unless a gate runs
it or it is listed as needing access.

`validate:*` reads and compares. `generate:*` writes the checked file that the
matching `validate:*` reads. `reproduce:*` rebuilds a frozen release.

## Database

| Command | Use it to |
| --- | --- |
| `npm run db:generate` | Write a new migration from the schema |
| `npm run db:plan -- --id=<id> --live` | See what a migration would change, without writing |
| `npm run db:migrate` | Apply migrations |
| `npm run db:push:local` | Push the schema to a disposable local database only |

## Data by hand

The scheduled jobs in `vercel.json` do this work. These commands write to the
database in `DATABASE_URL`, so preview first where a dry run exists.

| Command | Use it to |
| --- | --- |
| `npm run sync:factbook -- <source> --dry-run` | Refresh one country-fact source; `--help` lists them |
| `npm run sync:bills:all` | Refresh bills for the six covered legislatures |
| `npm run sync:wikidata` | Refresh heads of state and government |
| `npm run sync:ipu` | Refresh chambers and party seats |
| `npm run sync:elections-ipu` | Refresh election results |
| `npm run sync:elections-wikidata` | Add elections Wikidata knows and IPU does not |
| `npm run sync:elections-turnout` | Refresh turnout from International IDEA |
| `npm run sync:constitutions` | Refresh constitution texts |
| `npm run sync:government-taxonomy` | Refresh regime and government form |
| `npm run enrich:person-portraits` | Add licensed portraits for officeholders |
| `npm run ingest:ci` | Load the Index source scores |
| `npm run ingest:conditions:all` | Load the three Conditions dimensions as one release |
| `npm run pulse:v2:all` | Run the Pulse pipeline |
| `npm run seo:indexnow` | Tell search engines about changed pages |

## Operations

| Command | Use it to |
| --- | --- |
| `npm run report:pipeline-observability` | See recent job outcomes |
| `npm run report:error-monitoring` | See recorded errors |
| `npm run admin:set-password` | Hash a new admin password |
| `npm run regenerate:readme` | Rebuild README.md from its template |

## Names in older documents

Dated plans and evidence quote commands as they were. These have moved or
ended:

| Old name | Now |
| --- | --- |
| `sync:factbook:<source>` | `npm run sync:factbook -- <source>` |
| `sync:bills` | `npm run sync:bills:us` and `npm run sync:bills:uk` |
| `audit:research-governance` | `npm run audit:validators` |
| `ingest:conditions:hdi`, `:gpi`, `:economic` | `npm run ingest:conditions:all`; single dimensions could no longer be published |
| `backfill:canonical-capitals`, `backfill:upstream-vintage-labels` | Finished one-time repairs. The scripts stay for the migration record. |
| `validate:remaining-work-report`, `validate:operations-readiness` | Ended. They compared dated reports with today's checklist and route count. |
| `validate:rendered-module-ledger` | Ended. The attribution gate now reads the site's real imports; `data/rendered-module-ledger.v1.json` is a dated snapshot. Rebuild it with `npm run generate:rendered-module-ledger` before continuing EXP-001. |
