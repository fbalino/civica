# Serverless database operations

`civica-serverless-db-http/v2` defines how request-serving Civica code talks
to Neon PostgreSQL. It applies to `src/app` routes and `src/lib` query paths,
not to an operator's local migration or export tooling.

## Transport and connection model

- Civica uses Drizzle's Neon HTTP dialect and `createServerlessSql()` from
  `src/lib/db/index.ts`. The shared factory gives every Neon HTTP
  request 10 seconds to return its headers and a further 30 seconds to finish
  its response body, while preserving caller cancellation.
- The application does not create a process-local database pool. A Neon HTTP
  query or non-interactive transaction is a one-shot request, which matches
  request-serving work. Interactive/session transactions require Neon
  WebSockets and are not permitted in Civica server routes.
- One server process has at most 4 requests at the database at a time. Others
  wait in order for up to 20 seconds; one that gives up was never sent. The
  request's own time limits start when it is sent. The limit is for each
  process: with several server instances the database can see 4 from each.
- The transport sends a request again in one case only: PgBouncer refused it
  with "server login has been failing … (server_login_retry)" (code `08P01`,
  severity `FATAL`) before giving it a server connection, so nothing ran. It
  waits 0.25 to 3 seconds between tries, with a random part, for up to 25
  seconds after the first refusal. PgBouncer itself tries a failed login again
  only after 15 seconds.
- It never sends again after a timeout, a network failure, "out of memory", a
  lost server connection, or any other answer. A timeout therefore reaches the
  caller as an unavailable dependency rather than silently expanding work.

## Read, write, and transaction semantics

| Need | Required pattern | Why |
| --- | --- | --- |
| One read or write | One bounded Drizzle/Neon statement | HTTP completion has a clear database result or an honest error. |
| Coupled mutation | One SQL statement, database function, or a non-interactive Neon `transaction([...])` batch | The database owns atomicity; do not split a logical write across independent HTTP requests. |
| Interactive/session work | Do not add it to server routes | It needs the WebSocket driver and an explicit design review. |
| Refused before the statement ran | The transport waits and sends it again | PgBouncer never passed it to Postgres. |
| Retry after an uncertain write | Do not retry at transport level | A lost response may follow a committed write. |
| Scheduled replay | Use `withCronJob()` only | Its durable execution key, idempotency key, lease fence, and terminal outcome decide whether a replay is safe. |

There are no `db.transaction()` calls in request-serving Civica source today.
Existing high-consequence writes (cron claims, rate limiting, and pipeline
publication) are already single statements or stored database functions. New
multi-step writers must preserve that property before they are exposed to a
retrying caller.

## Failure and cancellation contract

The shared fetch wrapper forwards an upstream cancellation signal, also to a
request that is still waiting, and adds a fresh 10-second timeout per request.
Only a proven refusal is sent again. This avoids a client-side retry
duplicating a mutation after a transient HTTP failure. Route
and cron code must handle the rejected promise with their existing safe
unavailable/error outcome; they must not inspect or publish raw database
errors.

The focused tests inject a stalled HTTP request, a transient transport error,
caller cancellation, a burst of requests, and each kind of refusal. They prove
timeout propagation, one-attempt behavior, the limit, and cancellation
forwarding without touching Neon.

## A burst of first visits

Every deployment starts with an empty page cache. Country, constitution,
organization, and evidence pages are rendered on their first visit, so many
first visits at once become many database requests at once. The pooler opens up
to 64 Postgres processes for them, and a small compute can run out of memory
starting them. Four things keep a burst small:

- a link to such a page is not prefetched before the reader reaches for it
  (`src/lib/routing/on-demand-links.test.ts`);
- the limit above;
- a read that several parts of a page need goes through React `cache()` in an
  `async` function (a cached Drizzle query runs again at every `await`);
- whole-table reads that every country page repeats use `sharedRead()`, so
  pages rendered at the same time share one request.

## Primary-source verification

Verified 2026-12-25:

- [PgBouncer `check_fast_fail`](https://github.com/pgbouncer/pgbouncer/blob/master/src/objects.c): the "server login has been failing" refusal goes only to a client that has no server connection yet, and a new login is tried after [`server_login_retry`](https://www.pgbouncer.org/config.html), 15 seconds by default.
- [Neon's PgBouncer configuration](https://github.com/neondatabase/neon/blob/main/compute/etc/pgbouncer.ini): transaction pooling with `default_pool_size=64` and no change to `server_login_retry`. This is the published file; the running service may differ.

Verified 2026-07-18:

- [Neon serverless driver](https://neon.com/docs/serverless/serverless-driver): HTTP is for one-shot/non-interactive transactions; WebSockets are for session or interactive transactions; `fetchOptions` supports cancellation; HTTP request/response limit is 64 MB.
- [Neon serverless driver configuration](https://github.com/neondatabase/serverless/blob/main/CONFIG.md): the driver supports a global `fetchFunction`; its transaction API accepts only a query array or non-async query-builder function.

Run `npm run validate:serverless-db` after changing the shared database
factory, a serverless database client, request timeouts, retry behavior, or
transaction policy.
