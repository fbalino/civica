import assert from "node:assert/strict";
import { test } from "node:test";

import { sideWords } from "./words";

const side = (over: object) => ({ id: "x", sourceId: "imf_weo", factValue: null, factValueNumeric: 769.4, factUnit: "usd_billions", factYear: 2031, asOf: null, ...over });

test("each side is a publisher, a value in the fact's own unit, and a year", () => {
  const words = sideWords(side({ sourceId: "cia_factbook", factYear: 2024 }), "gdp_nominal_usd_billions", "2026-05-06T00:00:00Z");
  assert.equal(words.publisher, "CIA World Factbook");
  assert.match(words.value, /^\$769\.4 billion$/);
  assert.equal(words.when, "2024");
  assert.doesNotMatch(JSON.stringify(words), /cia_factbook|usd_billions/);
});

test("a year after the conflict was raised is called a forecast", () => {
  assert.equal(sideWords(side({}), "gdp_nominal_usd_billions", "2026-05-06T00:00:00Z").when, "forecast for 2031");
  assert.equal(sideWords(side({ factYear: null, asOf: "2025-12-31" }), "gdp_nominal_usd_billions", "2026-05-06T00:00:00Z").when, "2025");
});

test("a record that is gone says so instead of leaving a dash", () => {
  assert.deepEqual(sideWords(null, "population_total", "2026-05-06T00:00:00Z"), { publisher: "Record not kept", value: "No value", when: null });
});
