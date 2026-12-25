import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test, { after, before, beforeEach } from "node:test";

import { neonConfig } from "@neondatabase/serverless";

import { sharedRead } from "./shared-read";

/** A database that answers every read with no rows and remembers what was asked. */
const asked: string[] = [];
const previousFetch = neonConfig.fetchFunction;
const previousUrl = process.env.DATABASE_URL;

before(() => {
  process.env.DATABASE_URL = "postgresql://invalid:invalid@database.invalid/atlas";
  neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
    asked.push((JSON.parse(init.body) as { query: string }).query);
    return new Response(JSON.stringify({ fields: [], rows: [], rowCount: 0, command: "SELECT" }));
  };
});
beforeEach(() => void asked.splice(0));
after(() => {
  neonConfig.fetchFunction = previousFetch;
  if (previousUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = previousUrl;
});

test("the institutions of a country are read once by everyone who waits for them", async () => {
  const { getGovernmentBodies } = await import("./queries-government-bodies");
  // React's cache() hands every caller in a render this same value.
  const read = getGovernmentBodies("00000000-0000-0000-0000-000000000000");
  await Promise.all([read, read, read, read]);
  assert.equal(asked.length, 1);
});

test("no cached reader hands out a Drizzle query, which runs again at each await", () => {
  const unsaved = globSync("src/**/*.{ts,tsx}")
    .filter((file) => !file.includes(".test."))
    .filter((file) => /\bcache\(\s*(?!async\b)(?:\([^)]*\)|\w+)\s*(?::[^=]+)?=>\s*(?:\{\s*return\s+)?\(?\s*(?:db|getDb\(\))\s*\./.test(readFileSync(file, "utf8")));
  assert.deepEqual(unsaved, []);
});

test("the facts of a country take three reads, and only the facts asked for are resolved", async () => {
  const { getCanonicalFactsForJurisdiction } = await import("@/lib/factbook/reconcile/api");
  const facts = await getCanonicalFactsForJurisdiction("00000000-0000-0000-0000-000000000000", ["population_total", "vdem_row"]);
  assert.deepEqual(Object.keys(facts), ["population_total", "vdem_row"]);
  assert.ok(Object.values(facts).every(({ canonical, isDisputed }) => canonical === null && !isDisputed));
  assert.equal(asked.length, 3);
});

test("pages rendered at the same time share one read of the sources", async () => {
  const { getAllSources } = await import("./queries-sources");
  await Promise.all(Array.from({ length: 8 }, () => getAllSources()));
  assert.equal(asked.length, 1);
  await getAllSources();
  assert.equal(asked.length, 2, "a later page reads again");
});

test("a shared read keeps neither a value nor a failure", async () => {
  let reads = 0;
  const read = sharedRead(async () => {
    reads += 1;
    if (reads === 1) throw new Error("the database refused");
    return reads;
  });
  const first = await Promise.allSettled([read(), read()]);
  assert.deepEqual(first.map(({ status }) => status), ["rejected", "rejected"]);
  assert.equal(reads, 1);
  assert.equal(await read(), 2);
  assert.equal(await read(), 3);
});
