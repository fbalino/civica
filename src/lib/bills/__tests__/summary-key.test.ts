import assert from "node:assert/strict";
import test from "node:test";

import { makeCacheKey } from "../summarize";
import { summaryIsOf } from "../summary-key";

const treaty = (country: string) => `Projet de loi autorisant l’approbation de l’accord entre le Gouvernement de la République française et le Gouvernement ${country}`;

test("a summary is shown only where its cache entry can belong to no other bill", () => {
  const [one, other] = ["de la République du Kazakhstan", "d’Antigua-et-Barbuda"].map(treaty);
  // The two share one entry, so one of them carries the other's sentence.
  assert.equal(makeCacheKey("FR", one), makeCacheKey("FR", other));
  assert.equal(summaryIsOf({ title: "54344", longTitle: one }), false);
  assert.equal(summaryIsOf({ title: "Clean Water Act", longTitle: null }), true);
});
