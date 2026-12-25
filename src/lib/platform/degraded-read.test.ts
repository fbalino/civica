import assert from "node:assert/strict";
import test from "node:test";

import { reportDegradedRead } from "./degraded-read";

async function observe(databaseUrl: string | undefined) {
  const original = { url: process.env.DATABASE_URL, error: console.error };
  const lines: unknown[] = [];
  const events: unknown[] = [];
  if (databaseUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = databaseUrl;
  console.error = (...args: unknown[]) => lines.push(args.join(" "));
  try {
    await reportDegradedRead("api/countries/[slug]/bills.sources", async (event) => {
      events.push(event);
      throw new Error("unreachable database");
    }).catch(() => {});
  } finally {
    console.error = original.error;
    if (original.url === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = original.url;
  }
  return { lines, events };
}

test("a failed read names its route in the log even when the record cannot be stored", async () => {
  assert.deepEqual(await observe("postgres://fixture"), {
    lines: ["[api.countries.slug.bills.sources] degraded_read"],
    events: [
      {
        surface: "server",
        routeId: "api.countries.slug.bills.sources",
        errorCode: "route.degraded_read",
      },
    ],
  });
});

test("the credential-free build stays quiet", async () => {
  assert.deepEqual(await observe(undefined), { lines: [], events: [] });
});
