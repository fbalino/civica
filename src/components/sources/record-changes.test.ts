import assert from "node:assert/strict";
import { test } from "node:test";

import { ATLAS_CHANGE_KINDS, ATLAS_CORRECTION_STATUSES, PUBLIC_HISTORY_FIELDS } from "@/lib/atlas/change-history";
import { CHANGE_KINDS, CHANGED_FIELDS, CORRECTION_STATUSES } from "@/lib/factbook/reconcile/reader-language";
import { describeChanges } from "./record-changes";

const values = (field: string, before: unknown, after: unknown) => describeChanges([{ field, before, after }])[0].values;

test("every public field, kind of change, and correction status has words", () => {
  assert.deepEqual(Object.keys(CHANGED_FIELDS).sort(), [...PUBLIC_HISTORY_FIELDS.fact].sort());
  assert.deepEqual(Object.keys(CHANGE_KINDS).sort(), [...ATLAS_CHANGE_KINDS].sort());
  assert.deepEqual(Object.keys(CORRECTION_STATUSES).sort(), [...ATLAS_CORRECTION_STATUSES].sort());
});

test("no change is left out, and only the printed value stands for its own number", () => {
  const all = PUBLIC_HISTORY_FIELDS.fact.map((field) => ({ field, before: "a", after: "b" }));
  assert.deepEqual(describeChanges(all).map(({ field }) => field), PUBLIC_HISTORY_FIELDS.fact.filter((field) => field !== "fact_value_numeric"));
  assert.equal(describeChanges([{ field: "fact_value_numeric", before: 1, after: 2 }]).length, 1);
});

test("absence is said", () => {
  assert.deepEqual(values("fact_value", null, "12"), { before: "not recorded", after: "12" });
  assert.deepEqual(values("source_url", undefined, ""), { before: "not recorded", after: "empty" });
  assert.deepEqual(values("fact_value", false, true), { before: "no", after: "yes" });
});

test("codes become words, and a reviewer's note is not printed", () => {
  assert.deepEqual(values("status", "active", "rejected"), { before: "in use", after: "not used, it failed a check" });
  assert.deepEqual(values("source_id", "un_data", "world_bank"), { before: "United Nations", after: "World Bank" });
  assert.deepEqual(values("value_status", "observed", "not_applicable"), { before: "observed", after: "not applicable" });
  assert.equal(values("status_reason", null, "plausibility_envelope:x"), null);
});
