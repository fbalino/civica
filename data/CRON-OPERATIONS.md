# Cron delivery and recovery

**Contract:** `civica-cron-delivery/v1`
**Owner:** Civica platform operations
**Last reviewed:** 2026-07-14

This document explains how Civica's deployed scheduled jobs are authenticated,
deduplicated, serialized, retried, and investigated. The build-time source of
truth is `src/lib/api/cron-job-registry.ts`, which closes the scheduled adapter
registry against `vercel.json`.

## What the common boundary guarantees

Every route under `/api/cron/**` exports the same wrapped handler for `GET` and
`POST`.

1. The request must carry `Authorization: Bearer $CRON_SECRET`. A missing
   server secret, missing header, or wrong value returns the same `401` before
   any database work.
2. The registered job ID must match the exact request path.
3. A PostgreSQL job-wide lease allows only one active run of that job across
   application instances. A duplicate of that same logical delivery receives
   `202 job_in_progress`. A different delivery that cannot be recorded or
   queued receives an explicit `503 job_busy`; neither enters the job handler.
4. A scheduled delivery is identified by its registered job, route, and UTC
   schedule slot. Once it succeeds, another delivery for the same slot receives
   `200 duplicate_suppressed` without repeating the handler.
5. A failed or abandoned delivery can retry the same logical execution up to
   three total attempts. Every attempt has a monotonically increasing fence;
   an old worker cannot finalize a newer attempt.
6. The handler's real HTTP result is recorded before that result is returned.
   A `2xx` JSON response containing `ok: false` is normalized to failure, and a
   non-`2xx` JSON response containing `ok: true` is normalized to `ok: false`.
   If final bookkeeping cannot be confirmed, the caller receives `503` rather
   than an unrecorded success.

The lease lasts 30 minutes. The build gate proves every cron function's
declared or platform-default maximum duration leaves at least ten minutes of
lease margin.

## Scheduled and manual requests

Vercel's normal scheduled request is an authenticated `GET` with no query
parameters. It needs no extra header because the registered UTC schedule slot
is its durable identity.

Every `POST`, every `GET` with query parameters such as `?dryRun=1`, and
every request to a manual-only cron route (`pulse.v2.cluster`,
`pulse.v2.classify`) is a manual request and must also carry an
`Idempotency-Key` header. The key must be
1–120 characters from `A-Z`, `a-z`, `0-9`, `.`, `_`, `:`, or `-`.

`pulse.v2.cluster` and `pulse.v2.classify` are intentionally omitted from
`vercel.json` and registered under `MANUAL_CRON_PRODUCTION_ADAPTERS`:
`pulse.v2.cluster` requires the local ONNX embedding runtime unavailable on
Vercel, and `pulse.v2.classify` runs on the owner's subscription-CLI runtime.
Their HTTP routes remain deployed for operator-triggered manual runs with an
`Idempotency-Key` and are excluded from scheduled freshness alerts.

Example manual dry run:

```sh
curl -H "Authorization: Bearer $CRON_SECRET" \
  -H "Idempotency-Key: officeholders-dry-run-2026-07-14-a" \
  "https://civicaatlas.org/api/cron/factbook/sync-officeholders?dryRun=1"
```

Use one key for one exact method, path, and query. Reuse that same key to retry
the same failed request. Reusing it with changed inputs returns
`409 idempotency_key_conflict`. A successful key remains a durable no-op on
future reuse; it does not reset at midnight or at the next schedule slot.

The database stores only domain-separated SHA-256 identities for requests and
manual keys. It does not store the bearer secret, raw `Idempotency-Key`, request
body, upstream payload, or error text.

## Delivery model and writer responsibility

The system is deliberately honest about its limit: it provides durable
at-least-once recovery, not a claim of magical exactly-once execution. A
process can be terminated after a business write commits but before the cron
attempt is finalized. In that case a later retry may enter the handler again.

That retry is safe because the scheduled ingestion/sync writers are required
by DAT-012 to converge on the same canonical state when applied twice. The
job-wide lease prevents overlap, the delivery ledger suppresses known completed
duplicates, and the idempotent writer contract closes the crash gap. New cron
jobs must satisfy both contracts before being added to `vercel.json`.

Vercel delivery is best effort: a run can be missed, duplicated, or overlap a
prior long run, and Vercel does not automatically retry a failed invocation.
This is why Civica uses both database locking and reconciliation-style writers.

## Success and freshness

A run advances `sources.last_sync_at` only through the sanctioned
`markSourcesSynced*` API family and only after the complete aggregate job
succeeds with eligible rows. Atomic writers use
`markSourcesSyncedTransactionQuery()` or
`markSourcesSyncedFromInsertedRowsCte()` so domain rows and freshness commit
together. Jobs with multiple stages or connectors capture candidate freshness
and flush it once at the end. A partial officeholder portrait pass, a failed
classification stage, or any failed Pulse ingest connector returns a
non-success result and does not advance shared freshness.

Dry runs never advance freshness. A monitoring or verification job may expose
`healthOk: false` separately from its execution outcome so operators can tell
"the check ran" from "the checked system is healthy."

### Daily operations window (PLT-033)

Reader-facing jobs and monitors that run every day share one morning window
so the production database is busy once and can suspend the rest of the day:

| UTC | Job |
| --- | --- |
| 08:00–09:00 | Pulse ingest (every connector except GDELT), cluster, classify (locked on Vercel), score |
| 09:15 | `pulse.v2.review-sla` |
| 10:15 | `operations.health-alerts` (also dispatches recoveries) |
| 10:20 | `operations.error-alerts` (open events seen in the last 25 hours) |
| 10:30 | `operations.pipeline-alerts` |

The data imports keep their own earlier slots (01:00–06:30 UTC daily, plus
monthly and quarterly publisher syncs). The page rebuild,
`operations.refresh-pages`, runs nightly at 07:00 UTC, after that import
window (see below). The owner-Mac Pulse runner (APR-D176) is not a
Vercel job: it retrieves GDELT, clusters, classifies, and calls the score
route later in the day, so it wakes the database once more, and the Pulse
results it produces reach the cached pages at the next nightly rebuild
unless `operations.refresh-pages` is run by hand after it. The review-SLA deadlines themselves
are timestamps and are evaluated exactly on every read; the daily monitor
records escalation events and logs alerts once a day, so an item queued after
09:15 is first flagged the next morning. A critical item (24-hour deadline)
queued after 09:15 can therefore be past its deadline when first flagged.

### Nightly rebuild of changed pages (PLT-033, APR-D179)

Database-backed public pages are always served from the page cache and are
never rebuilt because a visitor or crawler arrived. Owner rule (2026-10-12,
amending APR-D178): `operations.refresh-pages` runs nightly at 04:00 Uruguay
time (07:00 UTC, schedule `0 7 * * *`), after every nightly import, and
rebuilds only the pages whose data changed.

- **Fingerprints.** The job computes two content fingerprints (MD5 over the
  ordered JSON text of the rows) for each country
  (`src/lib/platform/page-fingerprints.ts` lists the tables). The *profile*
  covers exactly what its layout, its three tabs, and its Governance Evidence
  page render, combined with inputs every profile shares (country list, source
  metadata without sync times, Index and Conditions releases including their
  rows). The *constitution* covers its Constitution Explorer page: that
  country's constitution rows and the shared list of countries the page offers
  for comparison. A new bill therefore rebuilds the profile, not the 1-2 MB
  Explorer page, and an edited constitution does not rebuild every profile.
  Both are stored in one `page_cache_fingerprints` value, half each. Bookkeeping
  columns that no page shows (`updated_at`, `created_at`,
  `fact_cache_refreshed_at`, and similar) are left out; timestamps a page
  does show stay in. The two read-only statements take about 4 seconds on
  production.
- **Dates that pass.** A vote goes from ahead to due, a term of office ends,
  and a cabinet list turns a year old without a row changing. The profile
  therefore also holds what the page's own functions say on the day of the run
  (`src/lib/platform/page-clock.ts`). Anything else on a country page that
  comes to depend on today's date belongs in that file.
- **What rebuilds.** When a country's profile differs from the value stored at
  its last successful rebuild, `/country/<slug>`, its `/civica-data` and
  `/constitution` tabs, and `/governance-evidence/<slug>` are regenerated; when
  its constitution differs, `/constitution/<slug>` is. A change to a shared
  input rebuilds that kind of page for every country. Unchanged country pages
  are not touched and are never rewritten into the page cache. The non-country
  pages (home, rankings, leaders, organizations, methodology, the sitemap, and
  the rest, about 80 URLs) are
  rebuilt every night without a fingerprint, because they read many tables
  across the site and a missed dependency would leave a page stale until
  the 30-day backstop.
- **How a page is rebuilt.** The job regenerates each page in place: it sends
  a `HEAD` request carrying the deployment's regeneration token
  (`x-prerender-revalidate`), the same request `res.revalidate()` sends. The
  host renders the page and replaces the cached copy only when the render
  succeeds. No page is ever marked stale, so a page that failed, or that the
  run did not reach, keeps being served from the cache and no visit triggers
  its rebuild. Do not go back to `revalidatePath()` for this: a route handler
  applies it only after the handler returns, so pages requested inside the run
  are still the old copies and each is then rebuilt by its next visitor.
- **Storing.** A new fingerprint is stored only after every page it covers was
  regenerated, in one upsert statement. A failed or unreached page leaves the
  previous value, so it is retried the next night.
- **Code changes** need no fingerprint: every deployment starts with an
  empty page cache.
- **Backstop.** Each page declares `revalidate = 2592000` (30 days). Because
  unchanged pages are deliberately not rebuilt, a shorter backstop would let
  crawler visits rebuild them. The backstop only matters if this job stops
  for a month; `operations.pipeline-alerts` reports a failed or missed run the
  same morning. Do not shorten it and do not return pages to
  `revalidate = 0`.
- **Dates on country pages.** Each source's date is the latest time Civica
  recorded that country's own rows from it
  (`src/lib/db/queries-country-source-dates.ts`), not the source-wide
  `sources.last_sync_at`, so one country's import does not change every
  country page.

Pacing and reporting:

- Four workers each spend at least two seconds per URL, so at most two page
  renders start per second. That bounds the database load and stays far below
  the 600-requests-per-minute firewall ceiling.
- Each request times out after 45 seconds and none starts after 650 seconds.
  Pages are taken in order: non-country pages, then whole profiles, then
  Explorer pages. A full rebuild is about 1,220 pages and may need more than
  one night; what is left keeps its cached copy and is rebuilt the next night.
- A cached page rethrows a failed database read whenever a database is
  configured (`src/lib/platform/cached-render.ts`), so a failed render never
  replaces the cached page with an "unavailable" state; Next.js keeps serving
  the previous good copy.
- Every non-200 response, timeout, network error, and response the host served
  from its cache instead of rendering (`cache-hit`, for example a rejected
  token) is a failed page. The response reports `countriesChanged`,
  `countriesUnchanged`, `sitePagesRebuilt`, `fingerprintMs`, `rowsRead`,
  `rowsWritten` (pages refreshed), `rowsRejected` (failed pages),
  `fingerprintsStored`, `pagesLeftForNextRun`, the failure counts by status,
  and up to 25 failed paths.
- The run fails with `502 pages_not_refreshed` when more than 1% of attempted
  pages failed, and with `502 refresh_unavailable` when none refreshed; a
  sitemap with no country pages, or a configured database that fails while
  building it or the fingerprints, is also a failed run.
- `?dryRun=1` (with an `Idempotency-Key`) lists the countries that would
  rebuild and why, and the number of pages to refresh, without
  requesting or storing anything.
- `?force=all` rebuilds every page; `?force=<slug>[,<slug>]` (up to 20)
  rebuilds only those countries, even when unchanged, and skips the
  non-country pages. An unknown slug fails with
  `400 unknown_country` before any work. Use this after a manual correction
  that must reach readers before the next night.
- The job is excluded from automatic recovery because a full rebuild can run
  for about eleven minutes.

A night with no data changes rebuilds only the non-country pages; a typical
night adds the handful of countries whose bills or cabinet records changed. A
full rebuild (first run or `force=all`) covers about 1,220 URLs.

### Atlas history identity

Scheduled Atlas writers that append public change history require a deliberate
`CIVICA_ATLAS_RELEASE_ID`. The CIA cabinet route validates it before selecting
a shard, reading the domain database, or crawling CIA pages; its dry run uses
the same check. The current live routine-refresh revision is
`atlas-routine-refresh-2026-09-17`. It names mutable routine updates under the
existing public method and is not the frozen `atlas-2026-07-11` publication, a
deployment identifier, or the one-off capital repair. A later revision must be
named deliberately and documented before the environment value is changed.

### Wikidata officeholders

Each run reads what else a person is called: the title of the English Wikipedia
article and the labels in six other languages and `mul`. An English label with
no name in common with any of them is not stored. The run stores the other name,
writes a line that begins with `!`, and counts it in `labelsRefused`. The label
itself needs a correction in Wikidata.

The party of a head of state or of government is read anew each time and
replaces the stored one: the preferred statement, else the one that began last,
else the only one that holds seats in the country's parliament. Where several
undated ones remain, the stored party is cleared. The dry run lists every party
it would replace or clear. Until the next run, pages leave out a party that
`src/lib/factbook/party-memberships.captured.json` contradicts.

### CIA World Leaders cabinet roster (DAT-037)

`factbook.cia-cabinets` reconciles each country's stored cabinet with the CIA
World Leaders page. The page lists titles and current holders and one "Last
Updated" date; it publishes no appointment dates, so the job never writes a
term start or end date.

- A term is identified by office and person. Each listed title's current
  holders become exactly the people the page lists, including every holder of
  a title listed several times. A title the page no longer lists releases its
  list position and its holders become former holders; nothing is deleted.
- The page date is one `cabinet_roster_last_updated` statement on the
  executive body, with a SHA-256 of the normalized roster in `source_hash`.
  It changes only when the date or roster content changes.
- The head-of-state and head-of-government rows never become offices or
  terms, which the Wikidata record owns. They are one `listed_heads` statement
  on the executive body, as JSON in the page's own words, dated by the
  `cabinet_roster_last_updated` statement beside it. Reader pages compare it
  with Wikidata where the list is newer than the archived Factbook, and a list
  of any age rules out a name it has somebody else for
  (`withoutRefuted` in `src/lib/country/leaders.ts`). Until a country's list is stored, the
  capture of 2026-12-25 in `heads-lists.captured.json` stands in for it.
- `retrieved_at` on these statements records the retrieval that established
  their current content, not the latest check. Per-country verification is the
  shard's successful execution record plus the `countriesVerified` and
  `countriesUnchanged` counters in the pipeline row.
- An unchanged shard is a successful run with `totalRowsWritten: 0` and no
  freshness stamp. `no_rows` now means no country could be verified.
- Each country commits in one transaction. Closed skips:
  `cabinet_office_identity_conflict` (a listed title matches a head or other
  non-roster office, or two stored offices share it),
  `cabinet_person_identity_conflict` (a listed name matches more than one
  stored person at the deciding tier), and `cabinet_roster_guard_failure` (the
  page would retire an implausible share of the cabinet, or its date is older
  than the stored roster date). None is retried automatically; investigate the
  named country.

Deployment caution: the pre-DAT-037 importer identifies terms by office,
person, and page date. Once the one-time repair has cleared stored dates,
running the old importer again would re-create dated duplicates on its first
visit to every country. Disable the project's cron jobs before any Instant
Rollback past DAT-037, and prefer a forward fix. The repair runbook is
`plan/evidence/DAT-037/README.md`.

## Durable records

Authoritative migration `0034_superb_the_fallen` creates three internal
operational relations:

- `cron_job_executions`: one logical scheduled slot or manual key, its request
  identity, retry count, and terminal HTTP outcome;
- `cron_job_attempts`: every acquired attempt, including expired, failed, and
  successful attempts; and
- `cron_job_leases`: the current job-wide holder and monotonically increasing
  fence, retained even while idle.

Execution and attempt evidence cannot be deleted or truncated. Completed
attempts cannot be rewritten. Lease and retry transitions are constrained by
database triggers and versioned PostgreSQL functions. Lease decisions use the
database clock after obtaining the job-row lock.

Authoritative migration `0035_equal_marvex` adds
`pulse_classification_delivery_bindings`. Each authenticated
`pulse.v2.classify` execution key is immutably bound to one classification
pipeline run. A later schedule slot may adopt the same unfinished run, but a
retry first resolves its retained binding before reading newer queue work.
The insert guard rejects another cron job or Pulse stage, and update, delete,
and truncate operations are rejected.

## Response guide

| Status | Meaning | Operator action |
| --- | --- | --- |
| `200 completed` | Handler and final bookkeeping succeeded. | None. |
| `200 duplicate_suppressed` | This successful logical delivery was already recorded. | None; do not invent a new manual key. |
| `202 job_in_progress` | This same logical delivery already owns the job-wide lease. | Respect `Retry-After`; inspect only if it outlives the lease. |
| `400 idempotency_key_required` | A manual/parameterized request omitted its key. | Repeat with a stable key. |
| `400 invalid_idempotency_key` | The key violated the bounded format. | Choose a compliant non-secret key. |
| `401` | The bearer is absent, wrong, or the server secret is unset. | Verify the Vercel environment without logging the value. |
| `405 method_not_allowed` | A method other than `GET` or `POST` reached the boundary. | Correct the caller. |
| `409 idempotency_key_conflict` | One manual key was reused for different inputs. | Investigate; use the old exact request or a genuinely new key. |
| `5xx handler_failed` | The job reported a real failure or partial result. | Correct the upstream/job problem, then retry the same logical request. |
| `503 retry_limit_exhausted` | Three attempts for this logical request failed. | Investigate before starting a new manual key. |
| `503 job_busy` | A different delivery owns the lease; this request was not recorded or queued. | Respect `Retry-After`, then repeat a manual request with the same key. A missed scheduled slot requires operator review because Vercel does not retry it. |
| `503 delivery_control_unavailable` | The ledger/lease could not be acquired. | Treat the job as not started; check database availability. |
| `503 delivery_finalization_failed` | The handler returned, but durable completion was not confirmed. | Inspect the ledger before retrying; reuse the same key/slot. |

## Automatic scheduled recovery

The daily `operations.health-alerts` run (10:15 UTC) also checks for bounded
recovery work. It re-delivers only an existing scheduled execution that
is still within 48 hours, has attempts remaining, and is either an expired
running attempt or a failed attempt with a closed transient outcome
(`upstream_timeout`, `upstream_rate_limited`, `upstream_unavailable`,
`upstream_network_error`, or `pipeline_observability_unavailable`). The first
retry waits at least 15 minutes and the second at least 60 minutes; because the
monitor runs daily, each retry in practice happens at the next 10:15 UTC run.
The shared three-attempt cap remains authoritative, and the 48-hour window
leaves room for two daily retries. Each health run dispatches at most four
executions, so after a broad overnight outage some jobs wait a further day or
simply recover at their own next scheduled slot.

Before acquiring a target, the destination route reads the retained row again
and rejects a missing, repaired, capped, non-transient, or currently leased
execution. It then uses the original execution key, schedule slot, job-wide
lease, and fencing path. The boundary passes that retained slot to handlers as
trusted internal context so calendar-derived work cannot change across
midnight. Dispatch is limited to registered routes on the canonical Civica
origin, uses the cron bearer only in an authorization header, and never follows
redirects.

Generic handler exceptions, invalid configuration, authentication or endpoint
errors, schema/mapping failures, empty/anomalous results, monitoring jobs, and
manual-only Pulse stages (`pulse.v2.classify`, `pulse.v2.cluster`) are not
retried automatically (nor scheduled on Vercel, because `pulse.v2.cluster`
lacks the local ONNX runtime there and `pulse.v2.classify` is locked to the
owner's subscription-CLI runtime). The 800-second Wikidata and officeholder routes remain operator-run so
they cannot consume the health monitor's own finalization window; all dispatched
recoveries have a 650-second transport deadline. A missed slot has no execution
row and remains a distinct alert requiring investigation; recovery never
invents or backfills a missed run. Automatic retry also never advances source
freshness unless the retried handler commits eligible rows through the normal
freshness API.

The pre-launch reconciliation verifier treats `warn` as an advisory completed
check: it returns `200 completed_with_findings` with `healthOk: false`. A true
`fail` remains a failing `503` execution. This does not change the strict live
release-quality validator or any publication gate.

The health and pipeline monitors also use existing cron execution outcomes as
a content-free transition ledger. Health incidents open after two consecutive
daily non-core observations (core application/database outages open on the
first run), repeat on each daily run while unchanged, and emit one recovery
line.
Pipeline alert sets open immediately, repeat after 72 hours while unchanged,
and emit one recovery line. These transitions suppress duplicate Runtime Log
lines without hiding current health payloads or changing pipeline-alert HTTP
failure status.

## Investigation queries

Use read-only queries and bound the job ID/time window. Do not edit these
relations manually.

```sql
SELECT job_id, trigger_kind, schedule_slot, request_mode, status,
       attempt_count, max_attempts, completed_at, response_status, result_code
FROM cron_job_executions
WHERE job_id = $1
ORDER BY created_at DESC
LIMIT 25;
```

```sql
SELECT attempt_id, ordinal, fence, status, started_at, completed_at,
       response_status, result_code
FROM cron_job_attempts
WHERE execution_key = $1
ORDER BY ordinal;
```

```sql
SELECT job_id, lease_fence, lease_expires_at, execution_key, attempt_id
FROM cron_job_leases
WHERE job_id = $1;
```

For a Pulse classification retry, inspect the immutable handoff before
considering any new queue work:

```sql
SELECT b.execution_key, b.classification_run_id, b.created_at,
       r.status, r.started_at, r.completed_at
FROM pulse_classification_delivery_bindings AS b
JOIN pulse_pipeline_runs AS r ON r.id = b.classification_run_id
WHERE b.execution_key = $1;
```

Reuse the same authenticated delivery key when recovering a manual classify
request. Never repoint or delete a binding to make newer work appear eligible.

If a lease is genuinely abandoned, do not clear it by hand. After expiry, the
next authenticated delivery atomically marks the old attempt expired, advances
the fence, and acquires a new lease. Repeated failure at the cap requires a new
operator decision and a new manual key; never rewrite or delete the evidence.

## Change checklist

Before adding or changing a cron job:

- register the production adapter, deployment schedule, and exact runtime job
  ID together;
- use `withCronJob()` once and export its result as both `GET` and `POST`;
- keep `runtime = "nodejs"` and `dynamic = "force-dynamic"`;
- make the underlying writer repeatable and dry-runnable;
- aggregate freshness until every required stage succeeds;
- return non-`2xx` with `ok: false` for execution failures or partial work;
- add source-shaped repeatability and outcome fixtures; and
- classify transient failures with a closed safe outcome so recovery cannot
  mistake a configuration, endpoint, schema, or data-quality defect for an
  outage;
- run `npm run validate:cron-safety`, `npm run validate:sync-freshness`, and
  `npm run validate:production-adapters`.

## Current official references

Reviewed 2026-07-14:

- [Vercel — Managing Cron Jobs](https://vercel.com/docs/cron-jobs/manage-cron-jobs)
- [Neon — Serverless driver](https://neon.com/docs/serverless/serverless-driver)
- [PostgreSQL — Explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html)
- [PostgreSQL — Date/time functions](https://www.postgresql.org/docs/current/functions-datetime.html)
- [PGlite — Getting started](https://pglite.dev/docs/)
