# Pages, design and caching

Read this before you add or change a page, a component or a style, or when a page
on the site still shows old content.

## Design

`DESIGN.md` is the design system. Read it first. `/design-system` shows every
token, component and chart live, with its states and the rule for using it; its
source is `src/app/design-system/registry/`.

- Everything exists once: tokens, then components, then the chart kit, then
  pages. A page has no color, size, spacing, easing or chart drawing of its own.
  If something is missing, add it to the system and the registry first.
- Use the roles and scales in `src/app/styles/tokens.css` (`--surface-*`,
  `--ink-*`, `--rule-*`, `--text-*`, `--s-*`, `--hair`, `--stroke`, `--z-*`, and
  the data colors by role).
- The look is Swiss: one typeface (Civica Grotesk), a neutral page, square
  corners, thin lines, no shadows, no capitals by CSS, no label above a page
  title. Color belongs to data and is never a verdict. `--font-code` is only for
  literal code and API snippets.
- Shared components live in `src/components/editorial/`,
  `src/components/sources/`, `src/components/country/`,
  `src/components/almanac/` and beside them in `src/components/`. Every chart
  comes from `src/components/charts/`. Compose these. Do not write a style block,
  a class or an element that repeats one.
- Stylesheets are layered: shared styles in `src/app/styles/`, one route's in
  `src/app/styles/routes/`, one component's beside the component. Import them
  where they are used, never in the root layout.
- `html { scrollbar-gutter: stable; }` stays in `src/app/styles/base.css`.
- Footer links that stay: The Record, API Docs, Design System, Status Page
  (`https://statuspage.incident.io/civica-atlas`), Licensing, Contact and GitHub
  (`src/lib/qa/link-asset-integrity.test.ts`).

Before a commit that touches UI: `npm run validate:design-tokens` and
`npm run validate:design-system`. Both stop the build, and their baselines only go
down. After you add a component or change its properties, run
`npm run generate:design-system`.

## Page caching

Public pages that read the database set `export const revalidate = 2592000;`
(30 days, a safety net). The few that must be live are listed in
`LIVE_PAGE_ROUTES` (`src/lib/platform/cache-consistency.ts`), and only those use
`revalidate = 0`. `validate:cache-consistency` enforces both.

Do not call `revalidatePath()` to refresh a page: it marks the page stale, and the
next visitor pays for the rebuild. The one call, in the nightly job, is for
addresses of countries that no longer exist. No check enforces this.

A page that depends on a country, release or series takes it from the path, not
from `searchParams`, which would render it on every request. Other view state is
read in the browser with `useSearchParams` inside `Suspense`, and the fallback is
the complete default view.

Country pages show their own source dates
(`src/lib/db/queries-country-source-dates.ts`), not the global
`sources.last_sync_at`.

## Why did my page not refresh?

The job `operations.refresh-pages` runs at 07:00 UTC and rebuilds pages in place.

- It rebuilds a country's pages only when the database content they render has
  changed. It rebuilds the other pages every night.
- Text that changes with the date alone has to be listed in `readingOn`
  (`src/lib/platform/page-clock.ts`), or the job sees no change.
- A page that fails, or that the run does not reach in time, keeps its old copy
  until the next night.
- A production deploy starts with an empty cache, so a code change shows as soon
  as it is deployed.

The job's route also accepts `?dryRun=1`, which lists what it would rebuild, and
`?force=all` or `?force=<country-slug>`. Calling it counts as calling production:
ask the owner first. Code: `src/lib/platform/page-rebuild.ts`. Operations:
`data/CRON-OPERATIONS.md`.

## Page weight

A client component receives only the fields it draws.
`validate:payload-budgets` runs after `next build` and fails when a page's HTML or
RSC payload, or a country tab's scripts, pass the limits in
`src/lib/platform/payload-budget.ts`. On a production deploy it only reports.

Pages that render on request (country tabs, constitutions, organizations,
`/compare`, one series or release) leave no file in a build, so each needs an
entry with a `sample` address. They are measured only when `DATABASE_URL` is set
(the check serves the build and requests them) or with
`npm run validate:payload-budgets -- --base-url=<origin>`. Without either, the
check names them as not measured. Measure before you finish a change to one.

## Small helpers that exist once

`capital` and `lowerFirst` (`src/lib/text/case.ts`), `plural`
(`src/lib/text/plural.ts`) and the five regions
(`src/lib/jurisdictions/regions.ts`). `src/lib/text/helpers-once.test.ts` fails
on a second copy.
