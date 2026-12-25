import assert from "node:assert/strict";
import test from "node:test";

import { incomeLayer, regimeLayer } from "@/components/charts/world/layers";
import { atlasLayerEdition, regimeYearWords } from "./layer-edition";
import { ATLAS_LAYER_KEYS } from "./map-layers";

const data = { values: {}, source: "" };

test("ATL-015 map exposes only source-native variables", () => {
  assert.deepEqual(ATLAS_LAYER_KEYS, ["regime", "income"]);
  // The address keeps a layer by the id the kit gives it.
  assert.deepEqual([regimeLayer(data).id, incomeLayer(data).id], ATLAS_LAYER_KEYS);
});

test("ATL-015 a class is the publisher's own string, and no value has its own name", () => {
  assert.deepEqual(regimeLayer(data).classes.map(({ key }) => key), ["Liberal Democracy", "Electoral Democracy", "Electoral Autocracy", "Closed Autocracy"]);
  assert.deepEqual(incomeLayer(data).classes.map(({ key }) => key), ["Low income", "Lower middle income", "Upper middle income", "High income"]);
  for (const layer of [regimeLayer(data), incomeLayer(data)]) {
    assert.ok(layer.missingLabel);
    assert.ok(!layer.classes.some(({ label }) => label === layer.missingLabel));
  }
});

test("the edition of a layer is said in words, and an unknown label as it is stored", () => {
  const edition = (upstreamVintageLabel: string | null) => atlasLayerEdition({ upstreamVintageLabel });
  assert.equal(edition("V-Dem v14 (via QoG CS Jan26)"), "Version 14, from the Quality of Government dataset of January 2026");
  assert.equal(edition("V-Dem v16"), "Version 16");
  assert.equal(edition("WB Country Classifications FY2026"), "Classification for fiscal year 2026");
  assert.equal(edition("Something new"), "Something new");
  assert.equal(edition(null), "Edition not on record");
});

test("a class says which year it describes, and never the stored release date", () => {
  assert.equal(regimeYearWords({ upstreamVintageLabel: "V-Dem v14 (via QoG CS Jan26)" }), "2022 or the nearest year with data");
  assert.equal(regimeYearWords({ upstreamVintageLabel: "V-Dem v16" }), "a year its source file does not give");
  assert.equal(regimeYearWords({ upstreamVintageLabel: null }), "a year its source file does not give");
});
