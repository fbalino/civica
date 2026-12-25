import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/pglite";

import { INDICATOR_WORLD_ROWS } from "@/lib/db/queries-indicators";

import { countryFingerprintQuery, sharedFingerprintQuery } from "./page-fingerprints";

test("the country list uses the sitemap's publication rule, so hidden slugs retire", () => {
  const { sql } = new PgDialect().sqlToQuery(countryFingerprintQuery());
  const countryList = sql.slice(sql.indexOf("WITH j AS"), sql.indexOf("bodies AS"));
  assert.match(countryList, /FROM jurisdictions WHERE lower\(name\) <> 'none'/);
});

test("an Explorer page depends on its own constitution and the comparison list only", () => {
  const dialect = new PgDialect();
  const { sql: country } = dialect.sqlToQuery(countryFingerprintQuery());
  assert.match(
    country,
    /max\(p\.d\) FILTER \(WHERE p\.part = 'constitution'\), ''\) AS constitution/,
  );
  const { sql: shared } = dialect.sqlToQuery(sharedFingerprintQuery());
  const [profile, constitution] = shared.split("AS profile");
  assert.doesNotMatch(profile!, /constitutions/);
  assert.match(
    constitution!,
    /ct\.year_updated[\s\S]*FROM constitutions ct[\s\S]*WHERE ct\.structured_articles IS NOT NULL/,
  );
});

test("Conditions rows the country panel renders are part of the shared fingerprint", () => {
  const { sql } = new PgDialect().sqlToQuery(sharedFingerprintQuery());
  for (const table of [
    "civica_conditions_calculations",
    "civica_conditions_scores",
    "civica_conditions_components",
  ]) {
    assert.match(sql, new RegExp(`FROM ${table} `), `${table} fingerprinted`);
  }
});

test("the figures of all states that every data page draws are part of the shared fingerprint", () => {
  const dialect = new PgDialect();
  const [profile] = dialect.sqlToQuery(sharedFingerprintQuery()).sql.split("AS profile");
  const drawn = dialect.sqlToQuery(INDICATOR_WORLD_ROWS).sql.replace(/\$\d+/g, "?").replace(/\s+/g, " ");
  assert.ok(profile!.replace(/\$\d+/g, "?").replace(/\s+/g, " ").includes(`FROM indicator_history history WHERE ${drawn}`), "the rows the page reads");
  assert.match(profile!, /FROM ci_research_panel_rows p/);
});

test("a new edition is drawn once it is as good as complete, not when its first countries arrive", async () => {
  const pg = new PGlite();
  await pg.exec(`CREATE TABLE indicator_history (jurisdiction_id int, source_id text, indicator text, year int, value float8);
    INSERT INTO indicator_history SELECT n, 'undp_hdi', 'hdi', 2023, 0.5 FROM generate_series(1, 100) n;
    INSERT INTO indicator_history SELECT n, 'undp_hdi', 'hdi', 2024, 0.6 FROM generate_series(1, 40) n;`);
  const years = async () => {
    const { rows } = await drizzle({ client: pg }).execute<{ year: number; n: number }>(sql`SELECT history.year, count(*)::int AS n FROM indicator_history history WHERE ${INDICATOR_WORLD_ROWS} GROUP BY 1`);
    return rows.map(({ year, n }) => [year, n]);
  };
  assert.deepEqual(await years(), [[2023, 100]]);
  await pg.exec("INSERT INTO indicator_history SELECT n, 'undp_hdi', 'hdi', 2024, 0.6 FROM generate_series(41, 95) n");
  assert.deepEqual(await years(), [[2024, 95]]);
  await pg.close();
});

test("what depends on the day is read by the pages' own functions, and not counted a second time in SQL", () => {
  const { sql } = new PgDialect().sqlToQuery(countryFingerprintQuery());
  assert.doesNotMatch(sql, /now\(\)|CURRENT_DATE/i);
  assert.match(readFileSync(new URL("./page-fingerprints.ts", import.meta.url), "utf8"), /profile: `\$\{row\.profile\}:\$\{reading\}`/);
});
