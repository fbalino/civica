import assert from "node:assert/strict";
import test from "node:test";
import { APPROACH_EXAMPLE } from "./approach-example";
import { getFactKey } from "./fact-keys";
import { resolveFromRows } from "./resolver";
import { resolveSourceLineage } from "./source-independence";
import type { FactRow } from "./types";

const def = getFactKey(APPROACH_EXAMPLE.factKey)!;

const rows: FactRow[] = APPROACH_EXAMPLE.records.map((record) => ({
  id: record.sourceId,
  jurisdictionId: "argentina",
  factKey: APPROACH_EXAMPLE.factKey,
  factGroup: "B",
  category: "demographics",
  sourceId: record.sourceId,
  sourceUrl: null,
  wikidataQid: null,
  wikidataPid: null,
  wikidataRank: record.sourceId === "wikidata" ? "preferred" : null,
  references: null,
  factValue: String(record.value),
  factValueNumeric: record.value,
  factUnit: "people",
  factYear: record.year,
  valueJson: null,
  asOf: null,
  // The Factbook's "2025 est." counts as a 2024 measurement.
  dataVintageYear: record.printed === "2025 est." ? 2024 : null,
  retrievedAt: "2026-05-05T00:00:00.000Z",
  upstreamVintageLabel: null,
  methodologyVersion: "test",
  status: "active",
  statusReason: null,
  sourceNote: null,
  valueType: record.kind,
  growthMethodology: null,
}));

test("the approach page's example gives the figure the page says it gives", () => {
  const result = resolveFromRows(rows, def, APPROACH_EXAMPLE.iso3);
  assert.equal(result.canonical?.sourceId, "un_data");
  assert.equal(result.canonical?.factValueNumeric, 45_696_160);
  assert.equal(result.canonicalIsProjection, false);
  assert.equal(result.proposedDisputes.length, 0);
});

test("the approach page's example keeps its account of lineage and the review margin", () => {
  const family = (sourceId: string) =>
    resolveSourceLineage({ sourceId, factKey: def.key, jurisdictionIso3: APPROACH_EXAMPLE.iso3 }).familyId;
  assert.equal(family("world_bank"), family("un_data"));
  assert.equal(def.materialErrorPctThreshold, 0.5);
});
