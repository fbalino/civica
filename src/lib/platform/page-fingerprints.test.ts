import assert from "node:assert/strict";
import test from "node:test";
import { PgDialect } from "drizzle-orm/pg-core";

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

test("an election date passing changes the country fingerprint without a row change", () => {
  const { sql } = new PgDialect().sqlToQuery(countryFingerprintQuery());
  const part = sql.slice(
    sql.indexOf("'elections-passed'"),
    sql.indexOf("'constitution'"),
  );
  assert.match(part, /x\.election_date < \(now\(\) AT TIME ZONE 'UTC'\)::date/);
  assert.match(part, /x\.election_date < date_trunc\('year', now\(\)/);
});
