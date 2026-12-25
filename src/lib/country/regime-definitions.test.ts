import assert from "node:assert/strict";
import test from "node:test";

import { REGIME_CLASSES } from "@/lib/charts/palette";
import { GLOSSARY_TERMS } from "@/lib/data/glossary";
import { regimeAnchor, regimeDefinition } from "./regime-definitions";

test("every class a map shows has a line that says what it means, and an entry in the glossary with the same words", () => {
  for (const { key } of REGIME_CLASSES) {
    const meaning = regimeDefinition(key);
    assert.ok(meaning, key);
    assert.ok(GLOSSARY_TERMS.find(({ id }) => id === regimeAnchor(key))?.definition.startsWith(meaning), key);
  }
  assert.equal(regimeDefinition("Something else"), null);
});
