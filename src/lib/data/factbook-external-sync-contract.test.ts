import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import path from "node:path";

import {
  createFactbookSyncHandler,
  type FactbookSyncSummaryLike,
} from "@/lib/api/cron-factbook-factory";

const adapters = [
  ["classifications", "sync-classifications.ts"],
  ["wdi", "sync-wdi.ts"],
  ["imf-weo", "sync-imf-weo.ts"],
  ["un-data", "sync-un-data.ts"],
  ["who-gho", "sync-who-gho.ts"],
  ["unesco-uis", "sync-unesco-uis.ts"],
  ["undp-hdi", "sync-undp-hdi.ts"],
  ["oecd-stat", "sync-oecd-stat.ts"],
  ["fao-faostat", "sync-fao-faostat.ts"],
  ["ilo-ilostat", "sync-ilo-ilostat.ts"],
  ["eurostat", "sync-eurostat.ts"],
  ["wto-stats", "sync-wto-stats.ts"],
  ["insee-fr", "sync-insee-fr.ts"],
  ["us-census", "sync-us-census.ts"],
  ["ons-uk", "sync-ons-uk.ts"],
  ["ibge-br", "sync-ibge-br.ts"],
  ["statcan-ca", "sync-statcan-ca.ts"],
  ["stats-sa", "sync-stats-sa.ts"],
] as const;

const requiredTargetAdapters = [
  "sync-wdi.ts",
  "sync-who-gho.ts",
  "sync-unesco-uis.ts",
  "sync-imf-weo.ts",
  "sync-un-data.ts",
  "sync-oecd-stat.ts",
  "sync-fao-faostat.ts",
  "sync-ilo-ilostat.ts",
  "sync-eurostat.ts",
  "sync-wto-stats.ts",
  "sync-ons-uk.ts",
  "sync-us-census.ts",
  "sync-statcan-ca.ts",
  "sync-undp-hdi.ts",
] as const;

function read(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

test("createFactbookSyncHandler forwards dryRun and fails closed on errors or empty writes", async () => {
  const observedDryRun: boolean[] = [];
  const baseSummary: FactbookSyncSummaryLike = {
    finishedAt: "2026-12-26T00:00:00.000Z",
    durationMs: 1_200,
    jurisdictionsInScope: 10,
    totalWritten: 5,
    countersByFactKey: { population_total: 5 },
    errors: [],
  };

  const okHandler = createFactbookSyncHandler("factbook.test", async (_db, opts) => {
    observedDryRun.push(opts.dryRun);
    return baseSummary;
  });

  const dryRes = await okHandler(new Request("https://civicaatlas.org/api/cron/factbook/sync-test?dryRun=1"));
  assert.equal(dryRes.status, 200);
  const liveRes = await okHandler(new Request("https://civicaatlas.org/api/cron/factbook/sync-test"));
  assert.equal(liveRes.status, 200);
  assert.deepEqual(observedDryRun, [true, false]);

  const errorHandler = createFactbookSyncHandler("factbook.test", async () => ({
    ...baseSummary,
    errors: ["upstream_error"],
  }));
  await assert.rejects(
    () => errorHandler(new Request("https://civicaatlas.org/api/cron/factbook/sync-test")),
    /factbook\.test/,
  );

  const emptyHandler = createFactbookSyncHandler("factbook.test", async () => ({
    ...baseSummary,
    totalWritten: 0,
  }));
  await assert.rejects(
    () => emptyHandler(new Request("https://civicaatlas.org/api/cron/factbook/sync-test")),
    /factbook\.test/,
  );
});

test("all external factbook cron adapters expose dry-run and fail-closed outcomes", () => {
  const etlRunnerSource = read("src/lib/factbook/reconcile/etl-runner.ts");
  assert.match(
    etlRunnerSource,
    /markExternalSourceSyncedAfterAggregateSuccess\(\{[\s\S]*?errors,[\s\S]*?markSynced:/,
    "etl-runner.ts does not pass its aggregate errors to the shared freshness gate",
  );
  assert.match(
    etlRunnerSource,
    /recordRequiredSubfeedOutcome\(\{\s*errors,\s*source,\s*target,\s*rowsWritten\s*\}\)/,
    "etl-runner.ts does not delegate recordSubfeed to recordRequiredSubfeedOutcome",
  );

  const factorySource = read("src/lib/api/cron-factbook-factory.ts");
  assert.match(
    factorySource,
    /searchParams\.get\("dryRun"\) === "1"/,
    "cron-factbook-factory.ts does not parse dryRun",
  );
  assert.match(
    factorySource,
    /assertExternalSyncSucceeded\(/,
    "cron-factbook-factory.ts does not enforce fail-closed external sync outcomes",
  );

  for (const [routeId, implementation] of adapters) {
    const route = read(`src/app/api/cron/factbook/sync-${routeId}/route.ts`);
    if (routeId === "classifications") {
      assert.match(
        route,
        /searchParams\.get\("dryRun"\) === "1"/,
        `${routeId} has no cron dry-run`,
      );
      assert.match(
        route,
        /assertRequiredClassificationOutputs\(/,
        `${routeId} can still return ok on an error or empty result`,
      );
    } else {
      const usesSharedFactory =
        /import\s*\{[^}]*\bcreateFactbookSyncHandler\b[^}]*\}\s*from\s*["']@\/lib\/api\/cron-factbook-factory["']/.test(
          route,
        ) &&
        new RegExp(
          `createFactbookSyncHandler\\(\\s*["']factbook\\.${routeId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`,
        ).test(route);
      const hasInlineContract =
        /searchParams\.get\("dryRun"\) === "1"/.test(route) &&
        /assertExternalSyncSucceeded\(/.test(route);
      assert.ok(
        usesSharedFactory || hasInlineContract,
        `${routeId} must either delegate to createFactbookSyncHandler("factbook.${routeId}", ...) or enforce dryRun and assertExternalSyncSucceeded inline`,
      );
    }

    const source = read(`src/lib/factbook/reconcile/${implementation}`);
    const usesSharedAggregateGate = source.includes(
      "markExternalSourceSyncedAfterAggregateSuccess",
    );
    const usesInlineAggregateGate = /errors\.length === 0 \? [^\n]+ : 0/.test(
      source,
    );
    const usesSharedEtlRunner =
      /from\s+["']\.\/etl-runner["']/.test(source) &&
      /\brunFactbookSync\b/.test(source);
    assert.ok(
      usesSharedAggregateGate || usesInlineAggregateGate || usesSharedEtlRunner,
      `${implementation} can stamp freshness after a partial failure`,
    );
    if (usesSharedAggregateGate) {
      assert.match(
        source,
        /markExternalSourceSyncedAfterAggregateSuccess\(\{[\s\S]*?errors,[\s\S]*?markSynced:/,
        `${implementation} does not pass its aggregate errors to the shared freshness gate`,
      );
    }
  }
});

test("multi-target adapters fail closed when any required target writes no usable rows", () => {
  for (const implementation of requiredTargetAdapters) {
    const source = read(`src/lib/factbook/reconcile/${implementation}`);
    const usesSharedEtlRunner =
      /from\s+["']\.\/etl-runner["']/.test(source) &&
      /\brunFactbookSync\b/.test(source);
    const hasInlineSubfeed =
      /recordRequiredSubfeedOutcome\(\{[\s\S]*?errors,[\s\S]*?rowsWritten:\s*counter\.written/.test(
        source,
      );
    const hasDelegatedSubfeed =
      usesSharedEtlRunner &&
      /ctx\.recordSubfeed\([\s\S]*?counter\.written/.test(source);
    assert.ok(
      hasInlineSubfeed || hasDelegatedSubfeed,
      `${implementation} does not assert its per-target usable-row outcome`,
    );
  }
});
