import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { getFactKey } from "./fact-keys";
import { METHOD_EXAMPLES } from "./method-examples";

const page = readFileSync("src/app/(reader)/country/methodology/reconciliation/page.tsx", "utf8");

test("every live comparison names a registered fact and the frozen example of the same fact", () => {
  for (const { factKey, frozen, place, shows } of METHOD_EXAMPLES) {
    assert.ok(getFactKey(factKey), factKey);
    assert.ok(page.includes(`id="${frozen}"`), `${frozen} is not on the page`);
    // The resolver decides, so the introduction never says which source wins.
    assert.doesNotMatch(shows, /\bwins?\b|World Bank|IMF|CIA|UN\b|IBGE/, `${place}: ${shows}`);
  }
  assert.equal(new Set(METHOD_EXAMPLES.map(({ frozen }) => frozen)).size, METHOD_EXAMPLES.length);
});

test("the page keeps all eight frozen examples, whichever of them have a live comparison", () => {
  assert.equal([...page.matchAll(/<h3 id="example-/g)].length, 8);
});
