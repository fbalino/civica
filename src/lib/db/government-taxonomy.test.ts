import assert from "node:assert/strict";
import test from "node:test";
import { PgDialect } from "drizzle-orm/pg-core";
import { DEFAULT_GOVERNMENT_TAXONOMY_VERSION } from "@/lib/government-taxonomy";
import { buildPeerLensCondition } from "./government-taxonomy";

const dialect = new PgDialect();

test("buildPeerLensCondition pins government_taxonomies.taxonomy_version for cgv", () => {
  const condition = buildPeerLensCondition("cgv", "parliamentary_democracy", {
    mode: "live",
    asOf: "live",
  });
  assert.ok(condition);
  const { sql, params } = dialect.sqlToQuery(condition);
  assert.match(sql, /gt\.taxonomy_version\s*=\s*\$/);
  assert.match(sql, /gt\.regime_type_cgv\s*=\s*\$/);
  assert.ok(params.includes(DEFAULT_GOVERNMENT_TAXONOMY_VERSION));
  assert.ok(params.includes("parliamentary_democracy"));
});

test("buildPeerLensCondition supports live and vintage modes for fact-backed lenses", () => {
  const live = buildPeerLensCondition("region", "Europe & Central Asia", {
    mode: "live",
    asOf: "live",
  });
  assert.ok(live);
  assert.match(dialect.sqlToQuery(live).sql, /FROM country_facts cf/);

  const vintage = buildPeerLensCondition("region", "Europe & Central Asia", {
    mode: "vintage",
    asOf: "Civica Atlas Reconciled v0.3-beta — vintage 2026-Q2",
  });
  assert.ok(vintage);
  assert.match(dialect.sqlToQuery(vintage).sql, /FROM country_fact_vintages v/);
});
