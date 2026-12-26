# Build, checks and CI

Read this before you add a check or a browser test, change the workflow, or when
a build or pull request fails. `docs/commands.md` lists the commands.

## The build

- `npm run build` runs `build:core`: the offline gates in
  `src/lib/platform/gate-registry.ts` in parallel, then `next build`, then the
  page size check.
- `npm run build:ci` is the same without credentials.
- Vercel runs `scripts/vercel-build.ts`. A production deploy runs the full build.
  A pull request preview runs only the `preview` gates, `next build` and the page
  size check. `[full-build]` in the last commit message forces the full one.

## Adding a gate

Add it to `BUILD_GATES`. A gate that behaves differently when `DATABASE_URL` is
set also goes into `PREVIEW_GATES`. A gate never writes files or depends on
another gate, because gates run at the same time and in any order.

Checks that no gate runs go through `npm run audit:validators`, which GitHub runs
on Mondays and which blocks nothing. `npm run validate:dead-code` rejects new
unreachable modules and unused exports.

## GitHub Actions

`.github/workflows/ci.yml` runs `gates`, `static`, `unit` (two shards), `browser`
and `browser-support` at the same time. `verify`, the required check, passes only
when all of them succeeded.

`src/lib/platform/ci-workflow-contract.ts` lists every command, condition,
expression and action the workflow may use, with the exact package script behind
each command. If you change one of those scripts, change it there too.
`validate:ci-workflow` enforces it.

## Browser tests

- Every `e2e/*.spec.ts` belongs to a step of `ci.yml` or to `WAITING_SPECS` in
  `src/lib/qa/browser-suites.ts`, which says what each one waits for.
- A test about database records calls `needsRecords()`. It runs only when
  `E2E_PERFORMANCE_FIXTURE_DB=1` points at a fixture database, which the
  workflow does not have yet.
- `npm run validate:ci-workflow -- --list` prints what no pull request runs.

## Index change control

Some Civica Index files are protected; `INDEX_PROTECTED_FILES` in
`src/lib/ci/index-change-control.ts` lists them. Editing one fails
`validate:index-change-control` until a record is appended to
`data/releases/index-change-control-v1/registry.v1.json`
(`npm run generate:index-change-control`). If somebody else records changes for
your task, leave the check failing and name the files you changed.

## Documentation checks

`validate:doc-references` checks that the commands, paths and pages named in the
instruction files exist, that `AGENTS.md` and `plan/current-handoff.md` stay
short, and that the handoff is not older than the plans.
