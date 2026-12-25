import assert from "node:assert/strict";
import test from "node:test";

import { reportDegradedRead } from "./degraded-read";

const LINE = "[api.countries.slug.bills.sources] degraded_read";
const EVENT = {
  surface: "server",
  routeId: "api.countries.slug.bills.sources",
  errorCode: "route.degraded_read",
};

async function observe(environment: { NODE_ENV: string; DATABASE_URL?: string }) {
  const original = { env: process.env, error: console.error };
  const lines: unknown[] = [];
  const events: unknown[] = [];
  process.env = { ...environment } as unknown as NodeJS.ProcessEnv;
  console.error = (...args: unknown[]) => lines.push(args.join(" "));
  try {
    // The monitoring write never settles, as in a database outage.
    await reportDegradedRead("api/countries/[slug]/bills.sources", (event) => {
      events.push(event);
      return new Promise(() => {});
    });
  } finally {
    process.env = original.env;
    console.error = original.error;
  }
  return { lines, events };
}

test("production logs and records a failed read without waiting on a dead database", async () => {
  assert.deepEqual(
    await observe({ NODE_ENV: "production", DATABASE_URL: "postgres://fixture" }),
    { lines: [LINE], events: [EVENT] },
  );
});

test("a development server logs but never writes a monitoring row", async () => {
  assert.deepEqual(
    await observe({ NODE_ENV: "development", DATABASE_URL: "postgres://fixture" }),
    { lines: [LINE], events: [] },
  );
});

test("the credential-free build stays quiet", async () => {
  assert.deepEqual(await observe({ NODE_ENV: "production" }), { lines: [], events: [] });
});
