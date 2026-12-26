# Civica Atlas: instructions for agents

Civica Atlas (`civicaatlas.org`) is a public comparative reference to how every
country is governed, where each fact shows its source. The main product is the
country profiles, the evidence behind institutions, the reconciliation of many
sources, source trails, exports and citation. `/atlas` is the world map. The
Civica Index, Conditions and Pulse are secondary research betas.

It runs on Next.js 16 (App Router), React 19, Drizzle, Neon Postgres and Vercel.

`plan/current-handoff.md` says what is in progress and what waits for the owner.
Read it before substantial work.

## Run and check

Node 22.12 or newer.

- `npm ci`
- `npm run dev` needs `DATABASE_URL`. `.env.example` lists every variable.
- `npm test`, `npm run typecheck`, `npm run validate:lint`
- `npm run build:ci` runs every gate and the production build without credentials.
- `npm run test:e2e` runs the browser tests.

`docs/commands.md` lists the rest.

## Rules that are expensive to break

- `.env.local` usually holds the production database. Ask the owner before any
  command that writes to it: the `sync:*`, `seed*`, `ingest*`, `pulse:*`,
  `backfill*`, `repair*`, `apply*` and `migrate*` scripts, `db:migrate`, or a
  call to `/api/cron/*`.
- Never print a secret or put one in a tracked file. The repository is public, so
  keep private names, local paths and quotes out of it too.
- Push, merge or deploy only when the owner asks. A merge to `main` goes live.
- Missing data stays missing. A publisher's figure keeps the publisher's name and
  scale. No grades and no verdicts.
- Never weaken a test or a gate to get a pass. If it encodes a rule that must
  change, change it on purpose and say so.

## Design

Read `DESIGN.md` before any UI work. Each thing exists once: tokens, then
components, then the chart kit, then pages. Before a UI commit run
`npm run validate:design-tokens` and `npm run validate:design-system`; their
baselines only go down.

- **Footer invariants:** the footer keeps links to The Record, API Docs, Design
  System, Status Page, Licensing, Contact and GitHub.
- **Page caching:** public database pages export `revalidate = 2592000`; only
  pages on the live list use `0` (`validate:cache-consistency`). A nightly job
  rebuilds them in place where data changed. Do not call `revalidatePath()` to
  refresh a page.

## Database

The schema is `src/lib/db/schema.ts`, with **104 tables**. Change it with
`db:generate`, `db:plan`, then `db:migrate`; never `db:push` against production.
Research evidence rows are append-only (`research-evidence-retention/v1`). Stamp a
source as synced only after its rows are committed (`validate:sync-freshness`).
Every `/api/cron/*` route uses `withCronJob()` and `CRON_SECRET`.

## Showing a fact

Elections, officeholders, top posts, parties, control of a legislature, place
names and dates each have one function that every page reads. Use it rather than
writing a second reading. `docs/agent-context/statements.md` lists them.

## How much to test

- Run the tests for what you changed, once. Run the full suite (`npm test`) once
  at the end.
- Do not benchmark, compare old and new, or re-run passing tests unless asked.
- Do what was asked. If you see other work worth doing, list it at the end and
  leave it.
- For a bug that is hard to reproduce, or a risky change such as a migration,
  check as much as you need.

## Where to read more

| When you | Read |
|---|---|
| touch the database, run a sync or edit a cron route | `docs/agent-context/data.md` |
| show a fact, name a publisher, write reader prose or touch rights | `docs/agent-context/statements.md` |
| change a page, component or style, or a page did not refresh | `docs/agent-context/pages.md` |
| add a check or test, or a build or pull request fails | `docs/agent-context/checks.md` |
| need to find where something lives | `docs/agent-context/INDEX.md` |
| need a past decision | `docs/decisions/` and `plan/DECISIONS.md` |

`npm run docs:search -- "<question>"` searches the project's current documents.
`docs/agent-context/search.md` says how to read the results and how to include old
plans and evidence.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
