import assert from "node:assert/strict";
import test from "node:test";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

import {
  JURISDICTION_FACT_CACHE_MAX_AGE_MS,
  readFreshCachedFieldFromRow,
} from "../api";
import { refreshJurisdictionCache } from "../cache";

async function createCacheDatabase() {
  const client = new PGlite();
  await client.exec(`
    CREATE TABLE jurisdictions (
      id uuid PRIMARY KEY,
      slug text UNIQUE NOT NULL,
      name text NOT NULL,
      type text NOT NULL DEFAULT 'sovereign_state',
      status_source_ids jsonb NOT NULL DEFAULT '["fixture"]'::jsonb,
      status_reviewed_at date NOT NULL DEFAULT '2026-01-01',
      status_note text NOT NULL DEFAULT 'fixture',
      iso3 text,
      capital text,
      population integer,
      gdp_billions real,
      area_sq_km integer,
      languages text,
      currency text,
      democracy_index real,
      fact_cache_refreshed_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    );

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
  `);

  let selects = 0;
  let updates = 0;
  const origQuery = client.query.bind(client);
  client.query = (async (sqlText: string, params?: unknown[], opts?: unknown) => {
    const trimmed = sqlText.trimStart().toUpperCase();
    if (trimmed.startsWith("SELECT")) selects += 1;
    else if (trimmed.startsWith("UPDATE")) updates += 1;
    return origQuery(sqlText, params as never, opts as never);
  }) as typeof client.query;

  return {
    client,
    db: drizzle(client) as never,
    resetCounts: () => {
      selects = 0;
      updates = 0;
    },
    counts: () => ({ selects, updates, total: selects + updates }),
  };
}

test("refreshJurisdictionCache reads in bulk, writes only changed rows, and keeps 24h cache freshness", async () => {
  const { client, db, resetCounts, counts } = await createCacheDatabase();
  try {
    const count = 10;
    for (let i = 1; i <= count; i++) {
      const id = `10000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
      await client.query(
        `INSERT INTO jurisdictions (id, slug, name, iso3) VALUES ($1, $2, $3, $4)`,
        [id, `country-${i}`, `Country ${i}`, `C${String(i).padStart(2, "0")}`],
      );
      await client.query(
        `INSERT INTO country_facts (jurisdiction_id, category, fact_key, fact_group, source_id, fact_value, fact_value_numeric, fact_year, as_of)
         VALUES
           ($1, 'identity', 'capital', 'A', 'cia_factbook', $2, NULL, 2024, '2024-01-01'),
           ($1, 'demographics', 'population_total', 'B', 'world_bank', $3, $4, 2025, '2025-01-01'),
           ($1, 'economy', 'gdp_ppp_usd_billions', 'B', 'imf_weo', $5, $6, 2025, '2025-01-01'),
           ($1, 'government', 'vdem_row', 'B', 'vdem', 'Liberal Democracy', NULL, 2025, '2025-01-01')`,
        [id, `Capital ${i}`, String(1_000_000 * i), 1_000_000 * i, String(100.5 * i), 100.5 * i],
      );
    }

    // 1. Cold full refresh: 2 bulk reads (jurisdictions + country_facts) + 10 changed-row updates = 12 queries.
    resetCounts();
    const day1 = new Date("2026-07-01T06:30:00.000Z");
    const first = await refreshJurisdictionCache(db, { now: () => day1 });
    const firstCounts = counts();
    assert.equal(first.errors.length, 0);
    assert.equal(first.jurisdictionsRefreshed, count);
    assert.equal(firstCounts.selects, 2);
    assert.equal(firstCounts.updates, count);

    // Verify stored values populated correctly.
    const row1 = (
      await client.query<{
        capital: string;
        population: number;
        gdp_billions: number;
        democracy_index: number;
        fact_cache_refreshed_at: Date;
      }>(
        "SELECT capital, population, gdp_billions, democracy_index, fact_cache_refreshed_at FROM jurisdictions WHERE slug = 'country-1'",
      )
    ).rows[0]!;
    assert.equal(row1.capital, "Capital 1");
    assert.equal(row1.population, 1_000_000);
    assert.equal(row1.democracy_index, 4);

    // 2. Immediate unchanged rerun (same hour): 2 bulk reads + 0 updates!
    resetCounts();
    const sameHour = new Date("2026-07-01T07:00:00.000Z");
    const second = await refreshJurisdictionCache(db, { now: () => sameHour });
    const secondCounts = counts();
    assert.equal(second.errors.length, 0);
    assert.equal(second.jurisdictionsRefreshed, count);
    assert.equal(secondCounts.selects, 2);
    assert.equal(secondCounts.updates, 0);

    // 3. Nightly rerun 24h later with 1 country changed: 2 bulk reads + 1 changed-row update + 1 bulk timestamp refresh = 4 queries!
    await client.query(
      `UPDATE country_facts SET fact_value = 'New Capital 1' WHERE fact_key = 'capital' AND jurisdiction_id = '10000000-0000-4000-8000-000000000001'`,
    );
    resetCounts();
    const day2 = new Date("2026-07-02T06:30:00.000Z");
    const third = await refreshJurisdictionCache(db, { now: () => day2 });
    const thirdCounts = counts();
    assert.equal(third.errors.length, 0);
    assert.equal(third.jurisdictionsRefreshed, count);
    assert.equal(thirdCounts.selects, 2);
    assert.equal(thirdCounts.updates, 2); // 1 changed row + 1 bulk timestamp refresh for the 9 unchanged rows

    // Confirm changed row got the new value AND unchanged row stayed fresh under the 24h read contract!
    const updated1 = (
      await client.query<{ capital: string; fact_cache_refreshed_at: Date }>(
        "SELECT capital, fact_cache_refreshed_at FROM jurisdictions WHERE slug = 'country-1'",
      )
    ).rows[0]!;
    const unchanged2 = (
      await client.query<{ capital: string; fact_cache_refreshed_at: Date }>(
        "SELECT capital, fact_cache_refreshed_at FROM jurisdictions WHERE slug = 'country-2'",
      )
    ).rows[0]!;
    assert.equal(updated1.capital, "New Capital 1");
    assert.equal(unchanged2.capital, "Capital 2");
    // Check freshness contract (adjust for local-tz timestamp without tz returned by PGlite)
    assert.ok(
      unchanged2.fact_cache_refreshed_at.getTime() > row1.fact_cache_refreshed_at.getTime(),
      "unchanged row timestamp must advance on nightly refresh so 24h freshness contract stays valid",
    );
    const readCheck = readFreshCachedFieldFromRow(
      { capital: unchanged2.capital, factCacheRefreshedAt: day2 },
      "capital",
      { now: new Date(day2.getTime() + JURISDICTION_FACT_CACHE_MAX_AGE_MS - 1000) },
    );
    assert.equal(readCheck.state, "fresh");
  } finally {
    await client.close();
  }
});
