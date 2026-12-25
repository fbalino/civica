import assert from "node:assert/strict";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";

import { fetchPublisher } from "./publisher-fetch";

async function withServer(
  respond: Parameters<typeof createServer>[1],
  run: (url: string) => Promise<void>,
): Promise<void> {
  const server = createServer(respond!);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

test("a publisher request names the site and keeps the caller's headers", async () => {
  let seen: IncomingHttpHeaders = {};
  await withServer(
    (request, response) => {
      seen = request.headers;
      response.end("ok");
    },
    async (url) => {
      await (await fetchPublisher(url, { headers: { Accept: "text/csv" } })).text();
    },
  );
  assert.equal(seen["user-agent"], "CivicaAtlas/1.0 (+https://civicaatlas.org)");
  assert.equal(seen.accept, "text/csv");
});

test("a publisher that never answers fails at the deadline", async () => {
  await withServer(
    () => {},
    async (url) => {
      await assert.rejects(fetchPublisher(url, { timeoutMs: 40 }), {
        name: "TimeoutError",
      });
    },
  );
});

test("a publisher that stalls halfway through the body fails at the deadline", async () => {
  await withServer(
    (_request, response) => {
      response.write("half");
    },
    async (url) => {
      const response = await fetchPublisher(url, { timeoutMs: 150 });
      await assert.rejects(response.text(), { name: "TimeoutError" });
    },
  );
});

test("a caller can still cancel before the deadline", async () => {
  await withServer(
    () => {},
    async (url) => {
      const controller = new AbortController();
      const pending = fetchPublisher(url, { signal: controller.signal });
      controller.abort();
      await assert.rejects(pending, { name: "AbortError" });
    },
  );
});
