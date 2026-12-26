# Database and data rules

Read this before you change the schema, write a query, or run a script that
touches the database.

## Writing to a database

`.env.local` usually holds the production connection. The scripts load it, so a
command you run locally changes the public site's data. Ask the owner before any
of these writes:

- every `sync:*`, `seed*`, `ingest*`, `pulse:*`, `backfill*`, `repair*`, `apply*`
  and `migrate*` script, and `db:migrate`;
- any call to `/api/cron/*`;
- any `:live` check. Most only read, but some try a write to prove that the
  database refuses it.

Some `generate:*` scripts read the database. Check before you run one.

Ways to look without writing:

- `npm run db:migrate -- --plan` lists pending migrations and writes nothing.
- `npm run db:plan -- --id=<migration-id> --live` counts affected rows and only
  reads. `--live` here is a flag, not one of the `:live` scripts.
- Many sync scripts accept a dry-run flag. A dry run still connects to the
  database, so check in the script that the flag skips every write:
  `npm run sync:factbook -- <source> --dry-run` writes nothing, and the same
  command without the flag writes.

`npm run db:push` refuses to run against production.
`CIVICA_ALLOW_DB_PUSH=local-only npm run db:push:local` is for a throwaway local
database.

## Changing the schema

The schema is `src/lib/db/schema.ts`. Its table count is written in `AGENTS.md`,
and `validate:doc-references` fails when the two differ.

1. Edit the schema.
2. `npm run db:generate`
3. `npm run db:plan -- --id=<migration-id> --live`
4. `npm run db:migrate`, after the owner says yes.

Details: `data/AUTHORITATIVE-MIGRATIONS.md`.

## Queries

- The SQL lives in `src/lib/db/queries-<domain>.ts` modules, which return shaped
  rows.
- Raw `db.execute` results go through `resultRows` or `parseRows` from
  `src/lib/db/rows.ts`.
- A client component never imports a runtime value that reaches `src/lib/db`
  (`scripts/client-bundle-boundary.test.ts`).

## Data contracts

| Subject | Rule | Owner and check |
|---|---|---|
| When a source last synced | Stamp `sources.last_sync_at` only with `markSourcesSynced*`, after the domain rows are committed. | `src/lib/db/source-freshness.ts`, `validate:sync-freshness` |
| Kind of jurisdiction | `jurisdiction-status/v1`. Only `sovereign_state` counts in sovereign totals. | `src/lib/jurisdictions/status-taxonomy.ts`, `validate:jurisdiction-status` |
| Missing values | An observed or disputed row carries a value. An absent one carries no value and a `value_status_reason`. Missing stays missing. | `src/lib/data/value-state.ts`, `validate:data-value-states` |
| Political parties | `political_parties` is the canonical table. Retire `legislature_parties` rows softly. Never infer a split or merger from names. | `validate:party-identity` |
| Research evidence | `research-evidence-retention/v1` keeps evidence rows append-only with database triggers. | `src/lib/research/evidence-retention.ts`, `data/RESEARCH-EVIDENCE-RETENTION.md`, `validate:research-evidence-retention` |
| Source inputs of a release | Each release records what went into it. | `src/lib/data/source-input-manifest.ts`, `validate:source-input-manifest` |
| Rebuilding a release from scratch | | `data/CLEAN-ROOM-REPRODUCTION.md`, `validate:clean-room` |

## Scheduled jobs

Every `/api/cron/*` route goes through `withCronJob()`, which checks the bearer
`CRON_SECRET`, records an idempotency key, takes a database lease and stores the
outcome. Schedules are in `vercel.json`. Read `data/CRON-OPERATIONS.md` before
you change a route; `validate:cron-safety` checks it.

## Environment variables

`.env.example` lists them, and `src/lib/env/contract.ts` says which context needs
which. Never copy a value into a tracked file, a log or a message.
