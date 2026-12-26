# Civica — Agent Instructions

## Product & Core Architecture

Civica Atlas (`civicaatlas.org`) is a provenance-first comparative reference to how every country is governed. Country profiles (Factbook), institutional evidence, the multi-source data waterfall/reconciliation engine, source trails, exports, and citation are the primary product; `/atlas` provides the global comparative map; Civica Index, Conditions, and Pulse remain secondary research-beta surfaces.

## Design System (Non-Negotiable)

- Read `DESIGN.md` before any UI work. `/design-system` (source: `src/app/design-system/registry/`) shows every token, component, and chart live, with its states, its properties, and the rule for using it.
- Everything exists once: tokens, then components, then the chart kit, then pages. A page contains no color, size, spacing, easing, or chart drawing of its own. If something is missing, add it to the system and to the registry first, then use it.
- Never hard-code design values: use the roles and scales in `src/app/styles/tokens.css` (`--surface-*`, `--ink-*`, `--rule-*`, `--text-*`, `--s-*`, `--hair`, `--stroke`, `--z-*`, and the data colors by role).
- Before every UI commit run `npm run validate:design-tokens` and `npm run validate:design-system`. Both are build gates, and their baselines only go down. After adding a component or changing its properties, run `npm run generate:design-system`.
- Stylesheets are layered (DESIGN.md, "Stylesheets"): shared styles in `src/app/styles/`, one route's styles in `src/app/styles/routes/`, one component's styles beside the component. Import them where they are used, never in the root layout.
- The look is Swiss (owner decision, 2026-12-25, APR-D181): one typeface (Civica Grotesk), a neutral page, square corners, thin lines, no shadows, no capitals by CSS, no label above a page title. Color belongs to data and is never a verdict. Reserve `--font-code` strictly for literal code/API snippets.
- Shared components live in `src/components/editorial/`, `src/components/sources/`, `src/components/country/`, `src/components/almanac/`, and beside them in `src/components/`; every chart comes from the kit in `src/components/charts/`. Compose them rather than writing a `<style>` block, a class, or an element that repeats one.
- Maintain `html { scrollbar-gutter: stable; }` in `src/app/styles/base.css`.
- Footer invariants: preserve links to The Record, API Docs, Design System, Status Page (`https://statuspage.incident.io/civica-atlas`), Licensing, Contact, and GitHub.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Database & Data Contracts

- Schema: `src/lib/db/schema.ts` — **104 tables** across core Atlas/Factbook, institutions/elections/constitutions, Index/Conditions, Pulse, and platform operations.
- Migrations: use `npm run db:generate`, `npm run db:plan -- --id=<migration-id> --live`, and `npm run db:migrate`. Never use `db:push` against production (`CIVICA_ALLOW_DB_PUSH=local-only npm run db:push:local` is for disposable local DBs only).
- **Source freshness (`sources.last_sync_at`):** stamp ONLY through `markSourcesSynced*` in `src/lib/db/source-freshness.ts` after committed domain writes. Enforced by `npm run validate:sync-freshness`.
- **Jurisdiction status:** `src/lib/jurisdictions/status-taxonomy.ts` owns `jurisdiction-status/v1`. Only `sovereign_state` enters sovereign totals. Validate with `npm run validate:jurisdiction-status`.
- **Data value states:** `src/lib/data/value-state.ts` owns `value_status` + `value_status_reason`. Observed/disputed rows carry values; absence states carry no value plus a reason (`npm run validate:data-value-states`).
- **Party identity:** `political_parties` is canonical; `legislature_parties` rows are soft-retired and never infer split/merge lineage from names (`npm run validate:party-identity`).
- **Research evidence retention:** `research-evidence-retention/v1` protects 35 relations via append-only triggers (`data/RESEARCH-EVIDENCE-RETENTION.md`, `npm run validate:research-evidence-retention`).
- **Cron routes:** every `/api/cron/*` route uses `withCronJob()` for bearer auth (`CRON_SECRET`), durable idempotency, DB lease, and terminal outcome recording (`data/CRON-OPERATIONS.md`, `npm run validate:cron-safety`).
- **Source-input manifests & exports:** `src/lib/data/source-input-manifest.ts` tracks release inputs (`npm run validate:source-input-manifest`). Clean-room reproduction (`data/CLEAN-ROOM-REPRODUCTION.md`) is verified by `npm run validate:clean-room`.

## One reading of a fact across pages

- When a country votes next: `getElectionOutlooks` (`src/lib/db/queries-election-outlook.ts`,
  rule in `src/lib/country/elections.ts`). Home, the country page and its data
  tab, `/elections`, and `/compare` read it and nothing else.
- Which past votes stand: `getQualifiedElections` leaves out the ones the
  Factbook contradicts and nothing else supports (`contradictedVotes`,
  `src/lib/elections/contradicted.ts`). Who cast a vote is told by the rule of
  its own day; `votes-in-bodies.ts` has the few no source settles.
- Officeholders in a page part or a file: `readOfficeholders`
  (`src/lib/country/officeholders.ts`). A route gets them only through
  `src/lib/db/queries-officeholders.ts`, so no file states a name, a party, a
  title, or a first day its page rejects.
- Who holds the two top posts, and whom the Factbook names instead:
  `topPosts` (`src/lib/country/top-posts.ts`). `lapsedPosts` names those whose
  term is over: they are in no list of people in office. A page or list that
  goes through stored rows takes the first day of each from `startInPost`.
  A name the CIA's list refutes (`withoutRefuted`) is printed nowhere: a list
  of stored rows goes through `underGivenNames`.
- The party of somebody in one of those posts: `withBelievedParties`
  (`src/lib/country/party-on-record.ts`). It gives none where the Factbook's
  election result or a later membership says otherwise.
- How a chamber is elected: `systemOfVote` and `systemLabel`
  (`src/lib/elections/system-names.ts`). Where IPU's kind does not fit its
  family, only the family is named.
- Who controls a legislature: `whoControls` (`src/lib/country/chamber-answer.ts`).
  Seats that no publisher signs are withheld with one sentence, the result of a
  partial or overtaken vote is told in the past with its date, and nobody is
  "short of a majority" while unreported seats could make one.
- What a country page says that changes with the day alone belongs in
  `readingOn` (`src/lib/platform/page-clock.ts`), or the nightly job will not
  rebuild the page when the day comes.
- Corrected place names: the one list in `src/lib/jurisdictions/reader-names.ts`,
  through `readerName` or `readerNameColumn`.
- Dates are written "October 28, 2029" through `formatPublicDate` or `writtenDate`.

## Rights, Attribution & Prose Discipline

- **Rights manifest:** `src/lib/rights/manifest.ts` (`/api/rights-manifest`, `/licensing#rights-manifest`) and `src/lib/claims/reuse-rights.ts` govern public reuse claims. Pending source terms never allow bulk export. Root `LICENSE` is all-rights-reserved (not open source); `NOTICE` records boundaries. Run `npm run validate:rights-manifest` and `npm run validate:rights-claims` after licensing/rights edits.
- **Publisher attribution:** numbers next to a publisher name or `SourceDot` must be that publisher's figure or carry `ValueOriginNote` "Civica calculation" (`src/lib/provenance/publisher-attribution-registry.ts`, `npm run validate:publisher-attribution`).
- **Reader prose & claims:** prose for `/about` and `/methodology*` lives in `content/*.md` using soft-failing `{{stats.* | "fallback"}}` / `{{state.*}}` templates and `{#anchor-id}` headings (`npm run validate:content-templates`). Register live numeric claims in `src/lib/claims/public-numeric-claims.ts` (`npm run validate:numeric-claims`).

## Page Caching & Build Pipeline

- **Page caching (owner rule):** public DB-backed pages set `export const revalidate = 2592000;` (30-day safety net) and are regenerated in place on schedule by `operations.refresh-pages`, which never marks a page stale (so never `revalidatePath()` there) (`npm run validate:cache-consistency`). Never set public pages to `revalidate = 0`. Country pages show per-country source dates (`src/lib/db/queries-country-source-dates.ts`), not global `sources.last_sync_at`. A page that depends on a country, release, or series takes it from the path, never from `searchParams` (which would render it per request); other view state is read in the browser with `useSearchParams` inside a React Suspense boundary whose fallback is the complete default view.
- **Page payload:** a client component gets only the fields it renders. `npm run validate:payload-budgets` runs after `next build` and fails when a page's HTML or RSC payload passes its limit in `src/lib/platform/payload-budget.ts` (a production deploy only reports it), or when the scripts of a country tab pass theirs. Pages that render on demand (country tabs, constitutions, organizations, `/compare`, one series or release) leave no file in a build: where `DATABASE_URL` is configured the check serves the build and requests them, and in GitHub and on Vercel it names them as not measured. So run the build with a database, or the check with `-- --base-url=<origin>`, before finishing a change to one of them. Each such page needs an entry with a `sample` address.
- **Database reads:** `src/lib/db/queries-<domain>.ts` modules own the SQL and return shaped rows; use `resultRows`/`parseRows` from `src/lib/db/rows.ts` for raw `db.execute` results. Small text helpers exist once too: `capital` and `lowerFirst` in `src/lib/text/case.ts`, `plural` in `src/lib/text/plural.ts`, and the five regions in `src/lib/jurisdictions/regions.ts` (`src/lib/text/helpers-once.test.ts`). A client component never imports a runtime value that reaches `src/lib/db` (`scripts/client-bundle-boundary.test.ts`).
- **Build & CI:** Vercel runs `scripts/vercel-build.ts`; full builds run `npm run build` (`build:core` = the offline gates in `src/lib/platform/gate-registry.ts`, run in parallel, then `next build` and the payload check), while PR previews run only the `preview` gates, `next build` and the payload check. Add a new offline gate to `BUILD_GATES`; add one that reads the live database to `PREVIEW_GATES` as well. A gate must only read the repository. An edit to a file under Index change control fails the build until its record is appended. Every `e2e/*.spec.ts` belongs to a step of `ci.yml` or to `WAITING_SPECS` in `src/lib/qa/browser-suites.ts`; a test about records calls `needsRecords()`, and `npm run validate:ci-workflow -- --list` prints what no pull request runs. `docs/commands.md` lists the commands worth knowing; checks no gate runs go through `npm run audit:validators` (weekly in GitHub, non-blocking), and `npm run validate:dead-code` rejects new unreachable modules and unused exports.
- **GitHub Actions:** `.github/workflows/ci.yml` runs `gates`, `static`, `unit` (sharded), `browser`, and `browser-support` in parallel; the required check `verify` passes only when all of them succeeded. `src/lib/platform/ci-workflow-contract.ts` lists every allowed command, condition, expression, and action with its inputs, plus the exact package script behind each command, so changing one of those scripts means changing it there too; `npm run validate:ci-workflow` enforces it. Browser specs that need data stay skipped until a fixture database sets `E2E_PERFORMANCE_FIXTURE_DB=1`.
- **Core env vars:** `.env.example` is authoritative (`DATABASE_URL`, `CRON_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`, `ANTHROPIC_API_KEY_CHAT`, etc.). Never copy secrets into tracked files.

## Context & Memory Routing

- Source routing index: `docs/agent-context/INDEX.md`
- Durable decisions: `docs/decisions/` (and historical `plan/DECISIONS.md`)
- Active modernization plan & handoff: `plan/MODERNIZATION-PLAN.md` and `plan/current-handoff.md`

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
