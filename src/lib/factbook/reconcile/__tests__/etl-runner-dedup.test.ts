import assert from "node:assert/strict";
import test from "node:test";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

import { countryFacts } from "@/lib/db/schema";
import { markSourcesSynced } from "@/lib/db/source-freshness";
import { assertExternalSyncSucceeded } from "@/lib/data/external-sync-outcome";
import { runFactbookSync } from "../etl-runner";
import { payloadHash } from "../_sync-common";
import { getFactKey } from "../fact-keys";

async function createEtlDatabase() {
  const client = new PGlite();
  await client.exec(`
    CREATE TABLE sources (
      id text PRIMARY KEY,
      last_sync_at timestamp
    );
    INSERT INTO sources (id) VALUES ('world_bank');

    CREATE TABLE fact_snapshots (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      source_id text NOT NULL,
      upstream_ref text NOT NULL,
      payload_hash text NOT NULL,
      payload jsonb NOT NULL,
      upstream_vintage_label text,
      created_at timestamp NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX idx_fact_snapshots_source_hash
      ON fact_snapshots (source_id, payload_hash);

    CREATE TABLE country_facts (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      jurisdiction_id uuid NOT NULL,
      category text NOT NULL,
      fact_key text NOT NULL,
      fact_value text,
      fact_value_numeric real,
      fact_unit text,
      fact_year integer,
      source_note text,
      created_at timestamp NOT NULL DEFAULT now(),
      fact_group text NOT NULL DEFAULT 'B',
      source_id text NOT NULL DEFAULT 'cia_factbook',
      source_url text,
      wikidata_qid text,
      wikidata_pid text,
      wikidata_rank text,
      "references" jsonb,
      source_hash text,
      value_json jsonb,
      as_of date,
      retrieved_at timestamp NOT NULL DEFAULT now(),
      upstream_vintage_label text,
      methodology_version text NOT NULL DEFAULT 'v0.2-beta',
      status text NOT NULL DEFAULT 'active',
      status_reason text,
      snapshot_id uuid,
      updated_at timestamp NOT NULL DEFAULT now(),
      value_type text NOT NULL DEFAULT 'measured',
      data_vintage_year integer,
      growth_methodology text,
      value_status text NOT NULL DEFAULT 'observed',
      value_status_reason text
    );
    CREATE UNIQUE INDEX idx_country_facts_jurisdiction_factkey_source
      ON country_facts (jurisdiction_id, fact_key, source_id);

    CREATE TABLE atlas_entity_change_history (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      entity_type text NOT NULL,
      entity_id text NOT NULL,
      entity_table text NOT NULL,
      operation text NOT NULL,
      change_kind text NOT NULL,
      changes jsonb NOT NULL,
      reason text NOT NULL,
      methodology_version text NOT NULL,
      release_id text NOT NULL,
      correction_log_id uuid,
      correction_status text,
      recorded_at timestamp NOT NULL DEFAULT now()
    );
  `);

  const baseDb = drizzle(client);
  let queryCount = 0;
  let inFlight = 0;
  let maxInFlight = 0;

  const track = <T>(promise: Promise<T>): Promise<T> => {
    queryCount += 1;
    inFlight += 1;
    if (inFlight > maxInFlight) maxInFlight = inFlight;
    return promise.finally(() => {
      inFlight -= 1;
    });
  };

  // Wrap execute + select/insert/update so every SQL round trip is counted.
  const countedDb = new Proxy(baseDb as unknown as Record<string, unknown>, {
    get(target, prop) {
      const value = Reflect.get(target, prop);
      if (prop === "execute" && typeof value === "function") {
        return (...args: unknown[]) => track(value.apply(target, args));
      }
      if (prop === "select" && typeof value === "function") {
        return (...args: unknown[]) => {
          const builder = value.apply(target, args);
          const wrapWhereable = (whereable: {
            where: (...wArgs: unknown[]) => {
              limit: (...lArgs: unknown[]) => Promise<unknown>;
              then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => Promise<unknown>;
            };
            leftJoin?: (...jArgs: unknown[]) => unknown;
          }) => ({
            leftJoin: (...jArgs: unknown[]) =>
              wrapWhereable(whereable.leftJoin!(...jArgs) as typeof whereable),
            where: (...wArgs: unknown[]) => {
              const whereBuilder = whereable.where(...wArgs);
              return {
                limit: (...lArgs: unknown[]) => track(whereBuilder.limit(...lArgs)),
                then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
                  track(Promise.resolve(whereBuilder)).then(resolve, reject),
              };
            },
          });
          return {
            from: (...fArgs: unknown[]) => wrapWhereable(builder.from(...fArgs)),
          };
        };
      }
      if (prop === "update" && typeof value === "function") {
        return (...args: unknown[]) => {
          const builder = value.apply(target, args);
          return {
            set: (...sArgs: unknown[]) => {
              const setBuilder = builder.set(...sArgs);
              return {
                where: (...wArgs: unknown[]) => track(Promise.resolve(setBuilder.where(...wArgs))),
              };
            },
          };
        };
      }
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

  return {
    client,
    baseDb: baseDb as never,
    db: countedDb as never,
    resetCounts: () => {
      queryCount = 0;
      maxInFlight = 0;
    },
    counts: () => ({ queryCount, maxInFlight }),
  };
}

test("runFactbookSync skips unchanged rows within 30 days, renews after 30 days, and cuts DB round trips", async () => {
  const { client, baseDb, db, resetCounts, counts } = await createEtlDatabase();
  try {
    const inflationDef = getFactKey("inflation_rate")!;
    const gdpGrowthDef = getFactKey("gdp_real_growth_rate")!;
    const unemploymentDef = getFactKey("unemployment_rate_pct")!;
    const lifeExpDef = getFactKey("life_expectancy_years")!;
    const factDefs = [inflationDef, gdpGrowthDef, unemploymentDef, lifeExpDef];

    // 25 countries x 4 indicators = 100 observations (scaled realistic sync).
    const jurisdictions = Array.from({ length: 25 }, (_, i) => ({
      id: `10000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      slug: `country-${i + 1}`,
      iso3: `C${String(i + 1).padStart(2, "0")}`,
    }));

    let currentNow = new Date("2026-07-01T00:00:00.000Z");
    const disputePairsSeen: number[] = [];
    const stampedRows: number[] = [];

    const runSync = async (overrideValue?: { countryIdx: number; factIdx: number; value: number }) =>
      runFactbookSync({
        sourceId: "world_bank",
        db,
        options: {
          atlasReleaseId: "atlas-test",
          now: () => currentNow,
          persistDisputes: (async (
            _db: unknown,
            touched: Array<{ jurisdictionId: string; factKey: string }>,
          ) => {
            disputePairsSeen.push(touched.length);
            return {
              jurisdictionsScanned: new Set(touched.map((t) => t.jurisdictionId)).size,
              pairsScanned: touched.length,
              proposedTotal: 0,
              inserted: 0,
              skippedDuplicate: 0,
              skippedNoFactGroup: 0,
              errors: [],
            };
          }) as never,
          markSynced: (async (
            ids: string | string[],
            opts: Parameters<typeof markSourcesSynced>[1],
          ) => {
            stampedRows.push(opts.rowsWritten);
            // Delegate to the sanctioned freshness writer on baseDb so queryCount isolates fact/preload queries.
            return markSourcesSynced(ids, {
              ...opts,
              at: opts.at ?? currentNow,
              executor: baseDb,
            });
          }) as never,
        },
        execute: async (ctx) => {
          for (let f = 0; f < factDefs.length; f++) {
            const def = factDefs[f]!;
            let written = 0;
            for (let c = 0; c < jurisdictions.length; c++) {
              const j = jurisdictions[c]!;
              const numericValue =
                overrideValue &&
                overrideValue.countryIdx === c &&
                overrideValue.factIdx === f
                  ? overrideValue.value
                  : Number((2.4 + c * 0.1 + f * 0.3).toFixed(2));
              const payload = { iso3: j.iso3, factKey: def.key, value: numericValue, year: 2025 };
              const ok = await ctx.writeObservation({
                jurisdictionId: j.id,
                jurisdictionSlug: j.slug,
                factKey: def.key,
                factKeyDef: def,
                sourceUrl: "https://data.worldbank.org/",
                upstreamRef: `wb:${j.iso3}:${def.key}:2025`,
                upstreamVintageLabel: "WDI 2026",
                upstreamPayload: payload,
                hash: payloadHash(payload),
                referencesPayload: [{ url: "https://data.worldbank.org/" }],
                numericValue,
                factYear: 2025,
                asOf: "2025-01-01",
                valueType: "measured",
                growthMethodology: def.key === "gdp_real_growth_rate" ? "annual_yoy" : null,
              });
              if (ok) written += 1;
            }
            ctx.recordSubfeed("world_bank", def.key, written);
          }
          return {};
        },
      });

    // 1. Cold run: 100 new observations -> 1 preload + 100*(1 snapshot CTE + 1 fact CTE) = 201 DB queries (vs 300 before).
    resetCounts();
    const first = await runSync();
    const coldCounts = counts();
    assert.equal(first.errors.length, 0);
    assert.equal(first.totalWritten, 100);
    assertExternalSyncSucceeded("factbook.wdi", first);
    assert.equal(coldCounts.queryCount, 201);
    assert.ok(coldCounts.maxInFlight <= 4);
    assert.deepEqual(disputePairsSeen, [100]);
    assert.deepEqual(stampedRows, [100]);

    const storedAfterFirst = (
      await client.query<{ retrieved_at: Date; updated_at: Date }>(
        "SELECT retrieved_at, updated_at FROM country_facts ORDER BY jurisdiction_id, fact_key LIMIT 1",
      )
    ).rows[0]!;

    // 2. Unchanged rerun 10 days later (<= 30 days): 1 preload query total, 0 writes, 0 disputes, 0 rows stamped!
    currentNow = new Date("2026-07-11T00:00:00.000Z");
    resetCounts();
    const unchangedRun = await runSync();
    const unchangedCounts = counts();
    assert.equal(unchangedRun.errors.length, 0);
    assert.equal(unchangedRun.totalWritten, 100);
    assertExternalSyncSucceeded("factbook.wdi", unchangedRun);
    assert.equal(unchangedCounts.queryCount, 1);
    assert.ok(unchangedCounts.maxInFlight <= 4);
    assert.equal(disputePairsSeen.length, 1); // persistProposedDisputes not invoked
    assert.deepEqual(stampedRows, [100, 0]); // source-freshness.ts rule kept: 0 writes -> no stamp

    const storedAfterUnchanged = (
      await client.query<{ retrieved_at: Date; updated_at: Date }>(
        "SELECT retrieved_at, updated_at FROM country_facts ORDER BY jurisdiction_id, fact_key LIMIT 1",
      )
    ).rows[0]!;
    assert.equal(storedAfterUnchanged.retrieved_at.getTime(), storedAfterFirst.retrieved_at.getTime());
    assert.equal(storedAfterUnchanged.updated_at.getTime(), storedAfterFirst.updated_at.getTime());

    // 3. Single changed observation 11 days later: 1 preload + 2 queries for the 1 changed row = 3 queries total!
    currentNow = new Date("2026-07-12T00:00:00.000Z");
    resetCounts();
    const oneChangedRun = await runSync({ countryIdx: 0, factIdx: 0, value: 9.99 });
    const oneChangedCounts = counts();
    assert.equal(oneChangedRun.errors.length, 0);
    assert.equal(oneChangedRun.totalWritten, 100);
    assert.equal(oneChangedCounts.queryCount, 3);
    assert.deepEqual(disputePairsSeen, [100, 1]);
    assert.deepEqual(stampedRows, [100, 0, 1]);

    // 4. Unchanged rerun 32 days after initial write (> 30 days on 99 rows; 1 row was updated 21 days ago):
    // 1 preload + 99 * 1 renewal CTE (snapshotId reused!) = 100 queries, 0 disputes, 99 rows mutated -> stamped!
    currentNow = new Date("2026-08-02T00:00:00.000Z");
    resetCounts();
    const renewalRun = await runSync({ countryIdx: 0, factIdx: 0, value: 9.99 });
    const renewalCounts = counts();
    assert.equal(renewalRun.errors.length, 0);
    assert.equal(renewalRun.totalWritten, 100);
    assert.equal(renewalCounts.queryCount, 100);
    assert.equal(disputePairsSeen.length, 2); // pure renewal does not trigger dispute persistence
    assert.deepEqual(stampedRows, [100, 0, 1, 99]);

    // Confirm history only recorded 100 inserts + 1 real update = 101 events (renewals wrote 0 history).
    const historyCount = Number(
      (await client.query<{ c: string }>("SELECT count(*) AS c FROM atlas_entity_change_history")).rows[0]!.c,
    );
    assert.equal(historyCount, 101);
  } finally {
    await client.close();
  }
});

test("runFactbookSync re-evaluates disputes on retry when the previous run wrote facts and failed in dispute persistence", async () => {
  const { client, db, resetCounts, counts } = await createEtlDatabase();
  try {
    const inflationDef = getFactKey("inflation_rate")!;
    const unemploymentDef = getFactKey("unemployment_rate_pct")!;
    const factDefs = [inflationDef, unemploymentDef];
    const jurisdictions = [
      { id: "20000000-0000-4000-8000-000000000001", slug: "alpha", iso3: "ALP" },
      { id: "20000000-0000-4000-8000-000000000002", slug: "beta", iso3: "BET" },
    ];

    let currentNow = new Date("2026-07-01T00:00:00.000Z");
    let disputeMode: "throw" | "return_error" | "ok" = "throw";
    const disputeBatches: Array<Array<{ jurisdictionId: string; factKey: string }>> = [];

    const runSync = async (overrideFirstValue?: number) =>
      runFactbookSync({
        sourceId: "world_bank",
        db,
        options: {
          atlasReleaseId: "atlas-test",
          now: () => currentNow,
          persistDisputes: (async (
            _db: unknown,
            touched: Array<{ jurisdictionId: string; factKey: string }>,
          ) => {
            disputeBatches.push(touched);
            if (disputeMode === "throw") {
              throw new Error("transient dispute db failure");
            }
            return {
              jurisdictionsScanned: new Set(touched.map((t) => t.jurisdictionId)).size,
              pairsScanned: touched.length,
              proposedTotal: 0,
              inserted: 0,
              skippedDuplicate: 0,
              skippedNoFactGroup: 0,
              errors: disputeMode === "return_error" ? ["dispute row error"] : [],
            };
          }) as never,
          markSynced: markSourcesSynced,
        },
        execute: async (ctx) => {
          for (let f = 0; f < factDefs.length; f++) {
            const def = factDefs[f]!;
            let written = 0;
            for (let c = 0; c < jurisdictions.length; c++) {
              const j = jurisdictions[c]!;
              const numericValue =
                overrideFirstValue !== undefined && c === 0 && f === 0
                  ? overrideFirstValue
                  : 3.5 + c + f;
              const payload = { iso3: j.iso3, factKey: def.key, value: numericValue, year: 2025 };
              const ok = await ctx.writeObservation({
                jurisdictionId: j.id,
                jurisdictionSlug: j.slug,
                factKey: def.key,
                factKeyDef: def,
                sourceUrl: "https://data.worldbank.org/",
                upstreamRef: `wb:${j.iso3}:${def.key}:2025`,
                upstreamVintageLabel: "WDI 2026",
                upstreamPayload: payload,
                hash: payloadHash(payload),
                referencesPayload: [{ url: "https://data.worldbank.org/" }],
                numericValue,
                factYear: 2025,
                asOf: "2025-01-01",
                valueType: "measured",
              });
              if (ok) written += 1;
            }
            ctx.recordSubfeed("world_bank", def.key, written);
          }
          return {};
        },
      });

    // Run 1: writes 4 facts, then dispute persistence throws -> sources.last_sync_at remains NULL.
    const run1 = await runSync();
    assert.equal(run1.errors.length, 1);
    assert.equal(disputeBatches.length, 1);
    assert.equal(disputeBatches[0]!.length, 4);
    const syncAtAfterRun1 = (
      await client.query<{ last_sync_at: Date | null }>(
        "SELECT last_sync_at FROM sources WHERE id = 'world_bank'",
      )
    ).rows[0]!.last_sync_at;
    assert.equal(syncAtAfterRun1, null);

    // Run 2 (retry 1h later, identical facts): 0 fact rewrites, STILL re-evaluates all 4 pairs,
    // and stamps sources.last_sync_at once disputes succeed!
    currentNow = new Date("2026-07-01T01:00:00.000Z");
    disputeMode = "ok";
    resetCounts();
    const run2 = await runSync();
    const run2Counts = counts();
    assert.equal(run2.errors.length, 0);
    assert.equal(disputeBatches.length, 2);
    assert.equal(disputeBatches[1]!.length, 4);
    // Only 1 preload query + 1 UPDATE sources stamp (0 fact writes!).
    assert.equal(run2Counts.queryCount, 2);
    const syncAtAfterRun2 = (
      await client.query<{ last_sync_at: Date | null }>(
        "SELECT last_sync_at FROM sources WHERE id = 'world_bank'",
      )
    ).rows[0]!.last_sync_at;
    assert.ok(syncAtAfterRun2 instanceof Date);

    // Run 3 (clean rerun 1h later): 1 preload query only, 0 dispute calls, 0 writes.
    currentNow = new Date("2026-07-01T02:00:00.000Z");
    resetCounts();
    const run3 = await runSync();
    assert.equal(run3.errors.length, 0);
    assert.equal(counts().queryCount, 1);
    assert.equal(disputeBatches.length, 2);

    // Run 4 (1 day later): 1 of 4 facts changes, dispute persistence returns an error.
    currentNow = new Date("2026-07-02T00:00:00.000Z");
    disputeMode = "return_error";
    const run4 = await runSync(9.9);
    assert.equal(run4.errors.length, 1);
    assert.equal(disputeBatches.length, 3);
    assert.equal(disputeBatches[2]!.length, 1);

    // Run 5 (retry 10m later, unchanged vs Run 4): re-evaluates ONLY the 1 unfinished pair!
    currentNow = new Date("2026-07-02T00:10:00.000Z");
    disputeMode = "ok";
    resetCounts();
    const run5 = await runSync(9.9);
    assert.equal(run5.errors.length, 0);
    assert.equal(disputeBatches.length, 4);
    assert.equal(disputeBatches[3]!.length, 1);
    assert.equal(disputeBatches[3]![0]!.factKey, "inflation_rate");
    assert.equal(counts().queryCount, 2); // 1 preload + 1 freshness stamp, 0 fact writes

    // Run 6 (clean rerun): back to 1 query, 0 disputes.
    currentNow = new Date("2026-07-02T00:20:00.000Z");
    resetCounts();
    const run6 = await runSync(9.9);
    assert.equal(run6.errors.length, 0);
    assert.equal(counts().queryCount, 1);
    assert.equal(disputeBatches.length, 4);
  } finally {
    await client.close();
  }
});

test("runFactbookSync recovers pending disputes even when the next run omits that fact and under non-UTC local timezones", async () => {
  const { client, db } = await createEtlDatabase();
  try {
    const inflationDef = getFactKey("inflation_rate")!;
    const unemploymentDef = getFactKey("unemployment_rate_pct")!;
    const alpha = { id: "30000000-0000-4000-8000-000000000001", slug: "alpha", iso3: "ALP" };
    const beta = { id: "30000000-0000-4000-8000-000000000002", slug: "beta", iso3: "BET" };

    let currentNow = new Date("2026-07-01T00:00:00.000Z");
    let failDisputes = false;
    const disputeBatches: Array<Array<{ jurisdictionId: string; factKey: string }>> = [];

    const runSubset = async (items: Array<{ j: typeof alpha; def: typeof inflationDef; value: number }>) =>
      runFactbookSync({
        sourceId: "world_bank",
        db,
        options: {
          atlasReleaseId: "atlas-test",
          now: () => currentNow,
          persistDisputes: (async (
            _db: unknown,
            touched: Array<{ jurisdictionId: string; factKey: string }>,
          ) => {
            disputeBatches.push(touched);
            if (failDisputes) throw new Error("dispute failure");
            return {
              jurisdictionsScanned: new Set(touched.map((t) => t.jurisdictionId)).size,
              pairsScanned: touched.length,
              proposedTotal: 0,
              inserted: 0,
              skippedDuplicate: 0,
              skippedNoFactGroup: 0,
              errors: [],
            };
          }) as never,
          markSynced: markSourcesSynced,
        },
        execute: async (ctx) => {
          for (const item of items) {
            const payload = { iso3: item.j.iso3, factKey: item.def.key, value: item.value, year: 2025 };
            await ctx.writeObservation({
              jurisdictionId: item.j.id,
              jurisdictionSlug: item.j.slug,
              factKey: item.def.key,
              factKeyDef: item.def,
              sourceUrl: "https://data.worldbank.org/",
              upstreamRef: `wb:${item.j.iso3}:${item.def.key}:2025`,
              upstreamVintageLabel: "WDI 2026",
              upstreamPayload: payload,
              hash: payloadHash(payload),
              referencesPayload: [{ url: "https://data.worldbank.org/" }],
              numericValue: item.value,
              factYear: 2025,
              asOf: "2025-01-01",
              valueType: "measured",
            });
          }
          return {};
        },
      });

    // Baseline clean run at T0 = 2026-07-01T00:00:00Z stamps sources.last_sync_at = 2026-07-01 00:00:00 (UTC).
    const r0 = await runSubset([{ j: alpha, def: inflationDef, value: 2.0 }]);
    assert.equal(r0.errors.length, 0);

    // Run A (1 hour later, < 3h Uruguay offset): alpha inflation changes to 3.0, disputes FAIL.
    currentNow = new Date("2026-07-01T01:00:00.000Z");
    failDisputes = true;
    const rA = await runSubset([{ j: alpha, def: inflationDef, value: 3.0 }]);
    assert.equal(rA.errors.length, 1);

    // Run B (10 minutes later): does NOT include alpha inflation; writes ONLY beta unemployment and succeeds.
    // Must STILL evaluate alpha inflation's pending dispute before advancing sources.last_sync_at!
    currentNow = new Date("2026-07-01T01:10:00.000Z");
    failDisputes = false;
    const rB = await runSubset([{ j: beta, def: unemploymentDef, value: 5.5 }]);
    assert.equal(rB.errors.length, 0);
    const runBPairs = disputeBatches[2]!.map((p) => `${p.jurisdictionId}|${p.factKey}`).sort();
    assert.deepEqual(
      runBPairs,
      [`${alpha.id}|inflation_rate`, `${beta.id}|unemployment_rate_pct`].sort(),
    );
  } finally {
    await client.close();
  }
});

test("runFactbookSync retries snapshot lookup after a concurrent insert race and fails the observation if still missing", async () => {
  const inflationDef = getFactKey("inflation_rate")!;
  const j = { id: "40000000-0000-4000-8000-000000000001", slug: "gamma", iso3: "GAM" };

  // Case A: CTE returns empty due to MVCC snapshot race, follow-up SELECT returns committed id.
  let selectCalls = 0;
  const writtenSnapshots: Array<string | null> = [];
  const raceDb = {
    execute: async () => ({ rows: [] }),
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            selectCalls += 1;
            return [{ id: "55555555-5555-4555-8555-555555555555" }];
          },
        }),
      }),
    }),
  } as never;

  const raceResult = await runFactbookSync({
    sourceId: "world_bank",
    db: raceDb,
    options: {
      atlasReleaseId: "atlas-test",
      writeFact: async (_db, write) => {
        writtenSnapshots.push((write.values.snapshotId as string | null) ?? null);
      },
      persistDisputes: (async () => ({
        jurisdictionsScanned: 1,
        pairsScanned: 1,
        proposedTotal: 0,
        inserted: 0,
        skippedDuplicate: 0,
        skippedNoFactGroup: 0,
        errors: [],
      })) as never,
      markSynced: (async () => ["world_bank"]) as never,
    },
    execute: async (ctx) => {
      const payload = { iso3: "GAM", value: 4.2 };
      const ok = await ctx.writeObservation({
        jurisdictionId: j.id,
        jurisdictionSlug: j.slug,
        factKey: inflationDef.key,
        factKeyDef: inflationDef,
        sourceUrl: "https://data.worldbank.org/",
        upstreamRef: "wb:GAM:inflation_rate:2025",
        upstreamVintageLabel: "WDI 2026",
        upstreamPayload: payload,
        hash: payloadHash(payload),
        referencesPayload: [{ url: "https://data.worldbank.org/" }],
        numericValue: 4.2,
        factYear: 2025,
        asOf: "2025-01-01",
      });
      assert.equal(ok, true);
      return {};
    },
  });
  assert.equal(raceResult.errors.length, 0);
  assert.equal(selectCalls, 1);
  assert.deepEqual(writtenSnapshots, ["55555555-5555-4555-8555-555555555555"]);

  // Case B: both CTE and follow-up SELECT return empty -> observation MUST fail rather than store snapshotId = null.
  let factWritesOnMissing = 0;
  const missingDb = {
    execute: async () => ({ rows: [] }),
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    }),
  } as never;

  const missingResult = await runFactbookSync({
    sourceId: "world_bank",
    db: missingDb,
    options: {
      atlasReleaseId: "atlas-test",
      writeFact: async () => {
        factWritesOnMissing += 1;
      },
      persistDisputes: (async () => ({
        jurisdictionsScanned: 0,
        pairsScanned: 0,
        proposedTotal: 0,
        inserted: 0,
        skippedDuplicate: 0,
        skippedNoFactGroup: 0,
        errors: [],
      })) as never,
      markSynced: (async () => []) as never,
    },
    execute: async (ctx) => {
      const payload = { iso3: "GAM", value: 4.3 };
      const ok = await ctx.writeObservation({
        jurisdictionId: j.id,
        jurisdictionSlug: j.slug,
        factKey: inflationDef.key,
        factKeyDef: inflationDef,
        sourceUrl: "https://data.worldbank.org/",
        upstreamRef: "wb:GAM:inflation_rate:2025",
        upstreamVintageLabel: "WDI 2026",
        upstreamPayload: payload,
        hash: payloadHash(payload),
        referencesPayload: [{ url: "https://data.worldbank.org/" }],
        numericValue: 4.3,
        factYear: 2025,
        asOf: "2025-01-01",
      });
      assert.equal(ok, false);
      return {};
    },
  });
  assert.equal(factWritesOnMissing, 0);
  assert.equal(missingResult.errors.length, 1);
  assert.match(missingResult.errors[0]!, /snapshot/i);
});

// Keep schema import referenced cleanly for type parity.
void countryFacts;
