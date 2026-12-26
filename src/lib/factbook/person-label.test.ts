import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { believedName } from "./person-label";

/** Every head of state and of government as Wikidata had them on December 25, 2026 (CC0): the English label, the title of the article, and the labels in other languages. */
const PEOPLE: Record<string, [label: string, title: string | null, labels: string[]]> = JSON.parse(readFileSync(new URL("./__fixtures__/person-names-2026-12-25.json", import.meta.url), "utf8"));

test("of all heads of state and of government three labels are refused, and each gets the name the rest of the item has", () => {
  const refused = Object.entries(PEOPLE).flatMap(([qid, [label, title, labels]]) => {
    const read = believedName(label, { title, labels });
    return read.refused === null ? [] : [[qid, read.refused, read.name]];
  });
  assert.ok(Object.keys(PEOPLE).length > 300);
  assert.deepEqual(refused, [["Q5441662", "Ben Do", "Feleti Teo"], ["Q98053664", "Hugo Chávez", "Mark Phillips"], ["Q123342092", "Edeupa Yerimin", "Russell Dlamini"]]);
});

test("a label is held against everything there is, and stands where one of the others bears it out", () => {
  // Another spelling, another alphabet's rendering, a regnal name beside a personal one.
  for (const [label, title, labels] of [["Alexander Samplin", "Aleksandr Samplin", ["Aljaksandr Ssamplin"]], ["Rex X of Ardenia", "Maha Sampleongkorn", ["Rex X"]], ["Ana Sample", "Someone Else", ["Ana Sample"]]] as const) {
    assert.equal(believedName(label, { title, labels }).refused, null, label);
  }
  assert.deepEqual(believedName("Mickey Vandal", { title: "Ana Sample (politician)", labels: ["Ana Sample"] }), { name: "Ana Sample", refused: "Mickey Vandal" });
  assert.deepEqual(believedName("Mickey Vandal", { title: null, labels: ["Ana Sample (Politikerin)"] }), { name: "Ana Sample", refused: "Mickey Vandal" });
  // Nothing to compare refuses nothing.
  assert.equal(believedName("Ana Sample", { title: null, labels: [] }).refused, null);
});
