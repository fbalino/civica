import assert from "node:assert/strict";
import test from "node:test";

import { nextSort, sortedOrder } from "./table-order";

test("rows without a value come last in both directions", () => {
  assert.deepEqual(sortedOrder([null, 2, undefined, 0, 7], "descending"), [4, 1, 3, 0, 2]);
  assert.deepEqual(sortedOrder([null, 2, undefined, 0, 7], "ascending"), [3, 1, 4, 0, 2]);
});

test("equal rows keep their order, and names sort as a reader expects", () => {
  assert.deepEqual(sortedOrder([1, 3, 1, 3], "descending"), [1, 3, 0, 2]);
  assert.deepEqual(sortedOrder(["Zambia", "Åland", "Benin"], "ascending"), [1, 2, 0]);
});

test("a heading starts with the largest number or the letter A, then turns round", () => {
  assert.deepEqual(nextSort(null, "population", true), { by: "population", direction: "descending" });
  assert.deepEqual(nextSort({ by: "population", direction: "descending" }, "population", true), { by: "population", direction: "ascending" });
  assert.deepEqual(nextSort({ by: "population", direction: "descending" }, "name", false), { by: "name", direction: "ascending" });
});
