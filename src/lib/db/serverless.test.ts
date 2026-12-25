import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";

import {
  createBoundedServerlessDbFetch,
  SERVERLESS_DB_HTTP_BODY_TIMEOUT_MS,
  SERVERLESS_DB_HTTP_TIMEOUT_MS,
  SERVERLESS_DB_OPERATION_CONTRACT_VERSION,
} from "./serverless";

test("serverless database fetch cancels a stalled HTTP request", async () => {
  let sawAbort = false;
  const stalled = ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener(
        "abort",
        () => {
          sawAbort = true;
          reject(init.signal?.reason);
        },
        { once: true },
      );
    })) as typeof fetch;
  const fetchWithTimeout = createBoundedServerlessDbFetch(stalled, 1);

  await assert.rejects(
    () => fetchWithTimeout("https://database.invalid/sql"),
    /timed out/,
  );
  assert.equal(sawAbort, true);
});

test("serverless database transport never retries an uncertain request", async () => {
  let attempts = 0;
  const transientFailure = (async () => {
    attempts++;
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  const fetchOnce = createBoundedServerlessDbFetch(transientFailure, 100);

  await assert.rejects(() => fetchOnce("https://database.invalid/sql"), /fetch failed/);
  assert.equal(attempts, 1);
});

test("serverless database fetch preserves caller cancellation", async () => {
  const caller = new AbortController();
  const stalled = ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), {
        once: true,
      });
    })) as typeof fetch;
  const fetchWithTimeout = createBoundedServerlessDbFetch(stalled, 100);
  const request = fetchWithTimeout("https://database.invalid/sql", {
    signal: caller.signal,
  });
  caller.abort(new Error("caller cancelled"));

  await assert.rejects(request, /caller cancelled/);
});

test("serverless database timeout covers a response body that never finishes", async () => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.write('{"rows":[');
    // The rest of the body never arrives.
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const fetchWithTimeout = createBoundedServerlessDbFetch(fetch, 1_000, 100);
  try {
    await assert.rejects(
      () => fetchWithTimeout(`http://127.0.0.1:${port}/sql`),
      /response body timed out/,
    );
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("serverless database fetch hands the driver the complete response", async () => {
  const upstream = (async () =>
    new Response('{"message":"syntax error"}', {
      status: 400,
      headers: { "content-type": "application/json", "x-request": "1" },
    })) as typeof fetch;
  const response = await createBoundedServerlessDbFetch(upstream, 100)(
    "https://database.invalid/sql",
  );
  assert.equal(response.ok, false);
  assert.equal(response.status, 400);
  assert.equal(response.headers.get("x-request"), "1");
  assert.deepEqual(await response.json(), { message: "syntax error" });
});

test("serverless database timeout remains a bounded operational constant", () => {
  assert.equal(SERVERLESS_DB_HTTP_TIMEOUT_MS, 10_000);
  assert.equal(SERVERLESS_DB_HTTP_BODY_TIMEOUT_MS, 30_000);
  assert.equal(SERVERLESS_DB_OPERATION_CONTRACT_VERSION, "civica-serverless-db-http/v2");
});
