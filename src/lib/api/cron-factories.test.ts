import assert from "node:assert/strict";
import test from "node:test";
import vercelConfig from "../../../vercel.json";
import { CRON_JOB_DEFINITIONS } from "./cron-job-registry";
import { createFactbookSyncHandler } from "./cron-factbook-factory";
import { createBillsCronHandler } from "./cron-bills-factory";

const STATISTICAL_FACTBOOK_JOBS = [
  ["factbook.eurostat", "/api/cron/factbook/sync-eurostat", "0 16 9 1,4,7,10 *"],
  ["factbook.fao-faostat", "/api/cron/factbook/sync-fao-faostat", "0 15 8 1,4,7,10 *"],
  ["factbook.ibge-br", "/api/cron/factbook/sync-ibge-br", "0 22 11 1,4,7,10 *"],
  ["factbook.ilo-ilostat", "/api/cron/factbook/sync-ilo-ilostat", "0 9 5 11 *"],
  ["factbook.imf-weo", "/api/cron/factbook/sync-imf-weo", "0 9 5 4,10 *"],
  ["factbook.insee-fr", "/api/cron/factbook/sync-insee-fr", "0 4 1 * *"],
  ["factbook.oecd-stat", "/api/cron/factbook/sync-oecd-stat", "0 14 7 1,4,7,10 *"],
  ["factbook.ons-uk", "/api/cron/factbook/sync-ons-uk", "0 19 11 1,4,7,10 *"],
  ["factbook.statcan-ca", "/api/cron/factbook/sync-statcan-ca", "0 21 11 1,4,7,10 *"],
  ["factbook.stats-sa", "/api/cron/factbook/sync-stats-sa", "0 23 11 1,4,7,10 *"],
  ["factbook.un-data", "/api/cron/factbook/sync-un-data", "0 11 3 1,4,7,10 *"],
  ["factbook.undp-hdi", "/api/cron/factbook/sync-undp-hdi", "0 13 6 1,4,7,10 *"],
  ["factbook.unesco-uis", "/api/cron/factbook/sync-unesco-uis", "0 12 4 1,4,7,10 *"],
  ["factbook.us-census", "/api/cron/factbook/sync-us-census", "0 18 11 1,4,7,10 *"],
  ["factbook.wdi", "/api/cron/factbook/sync-wdi", "0 8 2 1,4,7,10 *"],
  ["factbook.who-gho", "/api/cron/factbook/sync-who-gho", "0 10 2 1,4,7,10 *"],
  ["factbook.wto-stats", "/api/cron/factbook/sync-wto-stats", "0 9 25 1,4,7,10 *"],
] as const;

const BILLS_JOBS = [
  ["bills.us", "/api/cron/bills/us", "0 3 * * *"],
  ["bills.uk", "/api/cron/bills/uk", "30 3 * * *"],
  ["bills.ca", "/api/cron/bills/ca", "0 4 * * *"],
  ["bills.br", "/api/cron/bills/br", "30 4 * * *"],
  ["bills.de", "/api/cron/bills/de", "0 5 * * *"],
  ["bills.fr", "/api/cron/bills/fr", "30 5 * * *"],
] as const;

test("every statistical Factbook and bills cron route preserves its id, schedule, runtime, dynamic, and 300s maxDuration", async () => {
  const vercelByPath = new Map(
    vercelConfig.crons.map((c) => [c.path, c.schedule]),
  );
  const defById = new Map(CRON_JOB_DEFINITIONS.map((d) => [d.id, d]));

  for (const [id, routePath, expectedSchedule] of [
    ...STATISTICAL_FACTBOOK_JOBS,
    ...BILLS_JOBS,
  ]) {
    assert.equal(
      vercelByPath.get(routePath),
      expectedSchedule,
      `${id} vercel.json schedule`,
    );
    const def = defById.get(id);
    assert.ok(def, `${id} registered in CRON_JOB_DEFINITIONS`);
    assert.equal(def.route, routePath);
    assert.equal(def.schedule, expectedSchedule);
    assert.equal(def.retired, false);

    const mod = (await import(`@/app${routePath}/route`)) as {
      runtime?: string;
      dynamic?: string;
      maxDuration?: number;
      GET?: unknown;
      POST?: unknown;
    };
    assert.equal(mod.runtime, "nodejs", `${id} runtime`);
    assert.equal(mod.dynamic, "force-dynamic", `${id} dynamic`);
    assert.equal(mod.maxDuration, 300, `${id} maxDuration`);
    assert.equal(typeof mod.GET, "function", `${id} GET`);
    assert.equal(mod.GET, mod.POST, `${id} GET === POST`);
  }
});

test("createFactbookSyncHandler preserves exact JSON answer shape, dryRun, and extraFields", async () => {
  let receivedDryRun: boolean | null = null;
  const handler = createFactbookSyncHandler(
    "factbook.eurostat",
    async (_db, opts) => {
      receivedDryRun = opts.dryRun;
      return {
        finishedAt: "2026-12-26T12:00:00.000Z",
        durationMs: 2400,
        jurisdictionsInScope: 31,
        vintageLabel: "2026-Q4",
        totalWritten: 120,
        countersByFactKey: { gdp_usd_billions: 31 },
        disputes: { opened: 1 },
        errors: [],
      };
    },
    {
      extraFields: (summary) => ({
        vintageLabel: summary.vintageLabel,
        disputes: summary.disputes,
      }),
    },
  );

  const response = await handler(
    new Request("https://civicaatlas.org/api/cron/factbook/sync-eurostat?dryRun=1"),
  );
  assert.equal(receivedDryRun, true);
  assert.equal(response.status, 200);
  const body = (await response.json()) as Record<string, unknown>;
  assert.equal(body.ok, true);
  assert.equal(body.step, "factbook.eurostat.sync");
  assert.equal(typeof body.started, "string");
  assert.equal(body.finished, "2026-12-26T12:00:00.000Z");
  assert.equal(body.durationSec, 2);
  assert.equal(body.jurisdictionsInScope, 31);
  assert.equal(body.vintageLabel, "2026-Q4");
  assert.equal(body.totalWritten, 120);
  assert.deepEqual(body.perFact, { gdp_usd_billions: 31 });
  assert.deepEqual(body.disputes, { opened: 1 });
  assert.equal(body.errorCount, 0);
});

test("createBillsCronHandler returns a callable route handler", () => {
  const handler = createBillsCronHandler({
    jobId: "bills.us",
    jurisdictionSlug: "united-states",
    iso2: "US",
    fetchDrafts: async () => [],
  });
  assert.equal(typeof handler, "function");
});
