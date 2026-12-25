import assert from "node:assert/strict";
import test from "node:test";

import { neon, neonConfig } from "@neondatabase/serverless";

import { createServerlessSql } from "./index";
import {
  createBoundedServerlessDbFetch,
  createRequestSlots,
  createServerlessDbTransport,
  isRefusedBeforeStatement,
  SERVERLESS_DB_MAX_CONCURRENT_REQUESTS,
  SERVERLESS_DB_REFUSAL_BUDGET_MS,
  type ServerlessDbFetch,
} from "./serverless";

const URL_ = "https://database.invalid/sql";
const settled = () => new Promise<void>((resolve) => setImmediate(resolve));

/** As logged on the preview of 2026-12-25, 17:31:52 UTC. */
const REFUSAL = {
  message:
    "server login has been failing, cached error: could not fork new process for connection: Cannot allocate memory (server_login_retry)",
  code: "08P01",
  severity: "FATAL",
  "neon:retryable": true,
};
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** A database that answers each request with the next of `answers`, then with rows. Time passes only in `wait`. */
function scripted(answers: Array<() => Response | Promise<Response>>) {
  let clock = 0;
  let sent = 0;
  const waits: number[] = [];
  const transport = createServerlessDbTransport({
    send: (async () => {
      sent += 1;
      const next = answers.shift();
      return next ? next() : answer({ rows: [] });
    }) as ServerlessDbFetch,
    slots: createRequestSlots(1),
    now: () => clock,
    wait: async (ms) => {
      waits.push(ms);
      clock += ms;
    },
    random: () => 0.5,
  });
  return { transport, waits, sent: () => sent, elapsed: () => clock };
}

/** Holds every request open and counts how many are out at once. */
function counting() {
  let out = 0;
  let most = 0;
  let sent = 0;
  const open: Array<() => void> = [];
  const send = (() => {
    sent += 1;
    out += 1;
    most = Math.max(most, out);
    return new Promise<Response>((resolve) => {
      open.push(() => {
        out -= 1;
        resolve(answer({ rows: [] }));
      });
    });
  }) as ServerlessDbFetch;
  return { send, most: () => most, sent: () => sent, answerOne: () => open.shift()?.() };
}

test("a burst of page reads reaches the database a few at a time, and all are answered", async () => {
  const database = counting();
  const transport = createServerlessDbTransport({
    send: database.send,
    slots: createRequestSlots(SERVERLESS_DB_MAX_CONCURRENT_REQUESTS),
  });
  // Eight country pages at once, 25 reads each.
  const burst = Promise.all(Array.from({ length: 200 }, () => transport(URL_)));
  await settled();
  assert.equal(database.sent(), SERVERLESS_DB_MAX_CONCURRENT_REQUESTS);
  for (let answered = 0; answered < 200; answered += 1) {
    database.answerOne();
    await settled();
  }
  assert.equal((await burst).length, 200);
  assert.equal(database.most(), SERVERLESS_DB_MAX_CONCURRENT_REQUESTS);
});

test("a place is given back after a failure, in order of arrival", async () => {
  const slots = createRequestSlots(1);
  const order: number[] = [];
  const transport = createServerlessDbTransport({
    slots,
    send: (async (_url, init) => {
      const id = Number(init?.body);
      order.push(id);
      if (id === 1) throw new TypeError("fetch failed");
      return answer({ rows: [] });
    }) as ServerlessDbFetch,
  });
  const results = await Promise.allSettled([1, 2, 3].map((id) => transport(URL_, { body: String(id) })));
  assert.deepEqual(order, [1, 2, 3]);
  assert.deepEqual(results.map(({ status }) => status), ["rejected", "fulfilled", "fulfilled"]);
});

test("a request that gives up waiting, or is cancelled, is never sent and keeps no place", async () => {
  const database = counting();
  const slots = createRequestSlots(1);
  const transport = createServerlessDbTransport({ send: database.send, slots, queueTimeoutMs: 20 });
  const first = transport(URL_);
  const caller = new AbortController();
  const cancelled = transport(URL_, { signal: caller.signal });
  const late = transport(URL_);
  const checks = [
    assert.rejects(cancelled, /caller cancelled/),
    assert.rejects(late, /waited too long to be sent/),
  ];
  caller.abort(new Error("caller cancelled"));
  await Promise.all(checks);
  assert.equal(database.sent(), 1);

  database.answerOne();
  await first;
  const next = transport(URL_);
  await settled();
  database.answerOne();
  assert.equal((await next).status, 200);
});

test("a request's own time limit starts when it is sent, not while it waits", async () => {
  const answerAfter = (ms: number) =>
    ((_url, init) =>
      new Promise<Response>((resolve, reject) => {
        const timer = setTimeout(() => resolve(answer({ rows: [] })), ms);
        init?.signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(init.signal?.reason);
        });
      })) as ServerlessDbFetch;
  const transport = createServerlessDbTransport({
    send: createBoundedServerlessDbFetch(answerAfter(40), 100),
    slots: createRequestSlots(1),
  });
  // The last one waits 160 ms, longer than the 100 ms it may take itself.
  const responses = await Promise.all(Array.from({ length: 5 }, () => transport(URL_)));
  assert.ok(responses.every(({ ok }) => ok));
});

test("a refusal before the statement ran is sent again until the database lets it in", async () => {
  for (const status of [400, 500]) {
    const database = scripted([() => answer(REFUSAL, status), () => answer(REFUSAL, status)]);
    const response = await database.transport(URL_, { body: "insert" });
    assert.equal(response.status, 200);
    assert.equal(database.sent(), 3);
    assert.deepEqual(database.waits, [375, 750]);
  }
});

test("refused requests stop at the time budget, which outlasts PgBouncer's 15 seconds", async () => {
  const database = scripted(Array.from({ length: 100 }, () => () => answer(REFUSAL, 500)));
  const response = await database.transport(URL_);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), REFUSAL, "the driver still gets the database's own words");
  assert.ok(SERVERLESS_DB_REFUSAL_BUDGET_MS > 15_000);
  assert.equal(database.elapsed(), SERVERLESS_DB_REFUSAL_BUDGET_MS);
  assert.ok(database.sent() < 20, `${database.sent()} tries`);
  assert.ok(Math.max(...database.waits) <= 3_000);
});

test("refused requests do not come back together", async () => {
  const waitsFor = async (random: number) => {
    const waits: number[] = [];
    let left = 1;
    await createServerlessDbTransport({
      send: (async () => (left-- > 0 ? answer(REFUSAL, 500) : answer({}))) as ServerlessDbFetch,
      slots: createRequestSlots(1),
      wait: async (ms) => void waits.push(ms),
      random: () => random,
    })(URL_);
    return waits;
  };
  assert.deepEqual(await waitsFor(0), [250]);
  assert.deepEqual(await waitsFor(1), [500]);
});

test("a refused request gives its place to others while it waits", async () => {
  const slots = createRequestSlots(1);
  let letGo = () => {};
  let refused = false;
  const transport = createServerlessDbTransport({
    slots,
    send: (async () => {
      if (refused) return answer({ rows: [] });
      refused = true;
      return answer(REFUSAL, 500);
    }) as ServerlessDbFetch,
    wait: () => new Promise<void>((resolve) => (letGo = resolve)),
  });
  const first = transport(URL_);
  assert.equal((await transport(URL_)).status, 200);
  await settled();
  letGo();
  assert.equal((await first).status, 200);
});

const ONE_ATTEMPT: Array<[string, () => Response | Promise<Response>]> = [
  ["a timeout", () => Promise.reject(new Error("Serverless database request timed out"))],
  ["a network failure", () => Promise.reject(new TypeError("fetch failed"))],
  // What the same burst answered when a statement was already running.
  ["out of memory during a statement", () => answer({ message: "out of memory", code: "53200", severity: "ERROR" }, 400)],
  ["out of memory without a code", () => answer({ message: "out of memory" }, 400)],
  ["a server connection lost with the statement on it", () => answer({ ...REFUSAL, message: "server conn crashed?" }, 500)],
  ["a query time limit of the pooler", () => answer({ ...REFUSAL, message: "query_timeout" }, 500)],
  ["a refusal in words not known", () => answer({ ...REFUSAL, message: "Cannot allocate memory" }, 500)],
  ["the words of a refusal raised by a statement", () => answer({ ...REFUSAL, severity: "ERROR", code: "P0001" }, 400)],
  ["Neon's retryable mark alone", () => answer({ message: "unknown", "neon:retryable": true }, 500)],
  ["an answer that is not JSON", () => new Response(REFUSAL.message, { status: 500 })],
  ["an empty 502", () => new Response(null, { status: 502 })],
];
for (const [name, reply] of ONE_ATTEMPT) {
  test(`one attempt only: ${name}`, async () => {
    const database = scripted([reply]);
    await database.transport(URL_).then(
      (response) => assert.equal(response.ok, false),
      (error: unknown) => assert.ok(error instanceof Error),
    );
    assert.equal(database.sent(), 1);
    assert.deepEqual(database.waits, []);
  });
}

test("rows that quote a refusal are not one", () => {
  assert.equal(isRefusedBeforeStatement(200, JSON.stringify(REFUSAL)), false);
  assert.equal(isRefusedBeforeStatement(500, "null"), false);
});

test("the driver uses one transport however often it is installed", async () => {
  const before = neonConfig.fetchFunction;
  const database = counting();
  neonConfig.fetchFunction = database.send;
  try {
    const connection = "postgresql://invalid:invalid@database.invalid/atlas";
    createServerlessSql(connection);
    const installed = neonConfig.fetchFunction;
    createServerlessSql(connection);
    assert.equal(neonConfig.fetchFunction, installed);

    const sql = neon(connection);
    const reads = Array.from({ length: 12 }, () => sql`select 1`.then(() => "read", () => "not read"));
    await settled();
    await settled();
    assert.equal(database.sent(), SERVERLESS_DB_MAX_CONCURRENT_REQUESTS);
    for (let i = 0; i < 12; i += 1) {
      database.answerOne();
      await settled();
    }
    assert.equal((await Promise.all(reads)).length, 12);
    assert.equal(database.most(), SERVERLESS_DB_MAX_CONCURRENT_REQUESTS);
  } finally {
    neonConfig.fetchFunction = before;
  }
});
