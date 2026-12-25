import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { computeCabinetPlan } from "@/lib/factbook/cia-cabinets-sync";
import { runSparql } from "@/lib/factbook/reconcile/wikidata-client";
import {
  syncVdemRow,
  syncWorldBankClassifications,
} from "@/lib/factbook/reconcile/sync-classifications";
import { syncEurostat } from "@/lib/factbook/reconcile/sync-eurostat";
import { syncIbgeBr } from "@/lib/factbook/reconcile/sync-ibge-br";
import { syncIloIlostat } from "@/lib/factbook/reconcile/sync-ilo-ilostat";
import { syncImfWeo } from "@/lib/factbook/reconcile/sync-imf-weo";
import { syncInseeFr } from "@/lib/factbook/reconcile/sync-insee-fr";
import { syncOecdStat } from "@/lib/factbook/reconcile/sync-oecd-stat";
import { syncOnsUk } from "@/lib/factbook/reconcile/sync-ons-uk";
import { syncStatCanCa } from "@/lib/factbook/reconcile/sync-statcan-ca";
import { syncStatsSa } from "@/lib/factbook/reconcile/sync-stats-sa";
import { syncUnescoUis } from "@/lib/factbook/reconcile/sync-unesco-uis";
import { syncWorldBankWdi } from "@/lib/factbook/reconcile/sync-wdi";
import { syncWhoGho } from "@/lib/factbook/reconcile/sync-who-gho";
import { PUBLISHER_TIMEOUT_MS, runWithinPlatformLimit } from "@/lib/net/publisher-fetch";

/**
 * A publisher that accepts every request and never answers. Each job asks it
 * for several things and carries on after a failure, so without a run-wide
 * cutoff the per-request deadlines add up past the platform limit and the job
 * is killed with its errors unrecorded.
 */
const realFetch = globalThis.fetch;
const realNow = Date.now;
let opened = 0;
/** How far the job's clock has moved. It stands still until a publisher has kept the job waiting, so a busy machine takes no time from it. */
let waited = 0;

function stallEveryPublisher(): void {
  opened = 0;
  waited = 0;
  globalThis.fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      const signal = init?.signal;
      assert.ok(signal, "a publisher request went out without a deadline");
      if (signal.aborted) return reject(signal.reason);
      opened += 1;
      signal.addEventListener("abort", () => {
        waited = TO_ASK_MS;
        reject(signal.reason);
      }, { once: true });
      // The deadline timer alone does not keep the test process alive.
      const keepAlive = setTimeout(() => {}, 30_000);
      signal.addEventListener("abort", () => clearTimeout(keepAlive), { once: true });
    });
}

afterEach(() => {
  globalThis.fetch = realFetch;
  Date.now = realNow;
});

const TO_ASK_MS = 100;
/** Kept back after the last request. */
const RESERVED_MS = 60_000;

async function stalledRun<T>(job: () => Promise<T>): Promise<T> {
  stallEveryPublisher();
  const startedAt = realNow();
  Date.now = () => startedAt + waited;
  const result = await runWithinPlatformLimit(startedAt + RESERVED_MS + TO_ASK_MS, job);
  // One request that waited for its own deadline alone would take longer than this.
  const elapsedMs = realNow() - startedAt;
  assert.ok(elapsedMs < PUBLISHER_TIMEOUT_MS / 3, `the stalled run took ${elapsedMs} ms`);
  return result;
}

const place = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "fixtureland",
  iso2: "FX",
  iso3: "FIX",
};
const noDb = {} as never;
const single = { dryRun: true, jurisdiction: place };
const many = { dryRun: true, jurisdictions: [place] };

const jobs: Record<string, () => Promise<{ errors: string[]; totalWritten: number }>> = {
  "World Bank WDI": () => syncWorldBankWdi(noDb, many),
  "IMF WEO": () => syncImfWeo(noDb, many),
  "UNESCO UIS": () => syncUnescoUis(noDb, many),
  "WHO GHO": () => syncWhoGho(noDb, many),
  "OECD": () => syncOecdStat(noDb, many),
  "Eurostat": () => syncEurostat(noDb, many),
  "ILO": () => syncIloIlostat(noDb, many),
  "INSEE": () => syncInseeFr(noDb, single),
  "ONS": () => syncOnsUk(noDb, single),
  "IBGE": () => syncIbgeBr(noDb, single),
  "StatCan": () => syncStatCanCa(noDb, single),
  "Stats SA": () => {
    process.env.ANTHROPIC_API_KEY_RECONCILIATION ??= "fixture";
    return syncStatsSa(noDb, single);
  },
};

for (const [name, job] of Object.entries(jobs)) {
  test(`${name}: a stalled publisher ends the run with its errors recorded`, async () => {
    const summary = await stalledRun(job);
    assert.equal(opened, 1, "only the first request waits for the publisher");
    assert.ok(summary.errors.length > 1, "every missed indicator is recorded");
    assert.equal(summary.totalWritten, 0);
  });
}

test("the two classification downloads share one cutoff", async () => {
  const [worldBank, vdem] = await stalledRun(async () => [
    await syncWorldBankClassifications(noDb, many),
    await syncVdemRow(noDb, many),
  ]);
  assert.equal(opened, 1);
  assert.equal(worldBank.errors.length, 1);
  assert.equal(vdem.errors.length, 1);
});

test("the cabinet crawl stops waiting between pages once its time is up", async () => {
  const plan = await stalledRun(() =>
    computeCabinetPlan({ db: noDb, slugs: ["one", "two", "three"] }),
  );
  assert.equal(opened, 1);
  assert.deepEqual(plan.failed.map(({ slug }) => slug), ["one", "two", "three"]);
});

test("a Wikidata query gives up at the run's cutoff instead of retrying", async () => {
  await stalledRun(() =>
    assert.rejects(runSparql("SELECT * WHERE {}", { attempts: 3 }), /SPARQL query failed/),
  );
  assert.equal(opened, 1);
});
