import assert from "node:assert/strict";
import test from "node:test";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

import { countryFacts } from "@/lib/db/schema";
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
          return {
            from: (...fArgs: unknown[]) => {
              const fromBuilder = builder.from(...fArgs);
              return {
                where: (...wArgs: unknown[]) => {
                  const whereBuilder = fromBuilder.where(...wArgs);
                  return {
                    limit: (...lArgs: unknown[]) => track(whereBuilder.limit(...lArgs)),
                    then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
                      track(Promise.resolve(whereBuilder)).then(resolve, reject),
                  };
                },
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
    db: countedDb as never,
    resetCounts: () => {
      queryCount = 0;
      maxInFlight = 0;
    },
    counts: () => ({ queryCount, maxInFlight }),
  };
}

test("runFactbookSync skips unchanged rows within 30 days, renews after 30 days, and cuts DB round trips", async () => {
  const { client, db, resetCounts, counts } = await createEtlDatabase();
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
          markSynced: (async (_ids: unknown, opts: { rowsWritten: number }) => {
            stampedRows.push(opts.rowsWritten);
            return opts.rowsWritten > 0 ? ["world_bank"] : [];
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

// Keep schema import referenced cleanly for type parity.
void countryFacts;
