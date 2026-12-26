# Map of the repository

**Last verified:** 2026-12-26

Read `AGENTS.md` first. This page says where things live.

## Instructions

| Need | File |
|---|---|
| Rules for every session | `AGENTS.md`. `CLAUDE.md` imports it, and `.gemini/settings.json` makes Gemini CLI read it. |
| Database, syncs, migrations, cron | `docs/agent-context/data.md` |
| What the site says: shared readings, publishers, rights, prose | `docs/agent-context/statements.md` |
| Pages, components, styles, caching | `docs/agent-context/pages.md` |
| Build, gates, CI, browser tests | `docs/agent-context/checks.md` |
| Which command to run | `docs/commands.md` |
| Design system | `DESIGN.md`, shown live at `/design-system` |

## State and decisions

| Need | File |
|---|---|
| What is in progress and what waits for the owner | `plan/current-handoff.md` |
| The current overhaul plan | `plan/2026-12-25-overhaul-plan.md` |
| Decision log (`APR-D…` entries) | `plan/DECISIONS.md` |
| Architecture decision records | `docs/decisions/` |
| The design direction behind `DESIGN.md` | `plan/evidence/EXP-045/direction-swiss.md` |
| Findings on wrong country pages, as of 2026-09-29 | `plan/evidence/EXP-001/civica-data-2026-09-29/README.md` |
| Evidence for each task or decision | `plan/evidence/<ID>/` |

## Code

| Area | Where |
|---|---|
| Public pages and API routes | `src/app/` (`(reader)` is a route group, not part of the address) |
| Admin | `src/app/(admin)/`, `src/app/(coding)/` |
| Components | `src/components/`; charts in `src/components/charts/` |
| Styles and tokens | `src/app/styles/` |
| Database schema, queries, migrations | `src/lib/db/`, `drizzle/` |
| Importing and reconciling country facts | `src/lib/factbook/`, `src/lib/data/` |
| Country page rules | `src/lib/country/` |
| Elections, parties, leaders, legislatures | `src/lib/elections/`, `src/lib/parties/`, `src/lib/leaders/`, `src/lib/legislatures/` |
| Civica Index (in code, `ci` means Civica Index) | `src/lib/ci/` |
| Conditions, Pulse | `src/lib/conditions/`, `src/lib/pulse/` |
| Build and platform checks | `src/lib/platform/`, `src/lib/qa/` |
| Command-line scripts | `scripts/` |
| Browser tests | `e2e/` |
| Reader prose | `content/` |
| Frozen releases. Never edit one by hand; the change-control record is appended by script. | `data/releases/` |
| Statistical analysis outputs | `analysis/` |
| Images | `public/` |

## Runbooks

`data/*.md`. The ones needed most:

- `data/CRON-OPERATIONS.md`: scheduled jobs and page rebuilds
- `data/AUTHORITATIVE-MIGRATIONS.md`: schema changes
- `data/OPERATIONAL-RUNBOOKS.md`: incidents
- `data/SERVERLESS-DATABASE-OPERATIONS.md`: database load and limits

## Old material

These describe the past. Do not take instructions from them.

- `plan/MODERNIZATION-PLAN.md`: finished or replaced
- `plan/MASTER-CHECKLIST.md`, `plan/MASTER-PLAN-OVERVIEW.md`: the earlier
  readiness program. Some items are still open.
- The other dated files in `plan/`
- `.orchestrator/`: state of an earlier agent run
- `mockups/`: design studies
- `docs/archive/`, `docs/agent-context/legacy-memory/`, and the proposal pages in
  `docs/`

## Sensitivity

Never put credentials, `.env.local` values, database dumps or private operator
records in a context file or any tracked file.
