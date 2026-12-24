import assert from "node:assert/strict";
import test from "node:test";

import {
  buildJurisdictionIso3Lookup,
  normalizeExternalIso3,
} from "../aliases";

test("normalizeExternalIso3 maps XKX to XKS and normalizes casing/whitespace", () => {
  assert.equal(normalizeExternalIso3("XKX"), "XKS");
  assert.equal(normalizeExternalIso3(" xkx "), "XKS");
  assert.equal(normalizeExternalIso3("ury"), "URY");
  assert.equal(normalizeExternalIso3("JPN"), "JPN");
  assert.equal(normalizeExternalIso3(""), null);
  assert.equal(normalizeExternalIso3(null), null);
});

test("buildJurisdictionIso3Lookup resolves both XKS and XKX to Kosovo", () => {
  const kosovo = { id: "j-xks", iso3: "XKS", slug: "kosovo" };
  const uruguay = { id: "j-ury", iso3: "URY", slug: "uruguay" };
  const lookup = buildJurisdictionIso3Lookup([kosovo, uruguay]);

  assert.equal(lookup.get("XKS"), kosovo);
  assert.equal(lookup.get("XKX"), kosovo);
  assert.equal(lookup.get("URY"), uruguay);
  assert.equal(lookup.get("ZZZ"), undefined);
});
