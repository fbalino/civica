import assert from "node:assert/strict";
import test from "node:test";

import { classifyGovernment } from "@/lib/data/government-category";
import { formatGovernmentType } from "./clean";

test("stored government types keep their full meaning as labels", () => {
  // `jurisdictions.government_type` for France and Romania. Compare once cut it to "Presidential".
  assert.equal(formatGovernmentType("semi_presidential_republic"), "Semi-Presidential Republic");
  // The CIA wording of the same type reads the same way.
  assert.equal(formatGovernmentType("semi-presidential republic"), "Semi-Presidential Republic");
  assert.equal(formatGovernmentType("presidential_republic"), "Presidential Republic");
  assert.equal(formatGovernmentType(null), "");
  assert.equal(classifyGovernment("semi_presidential_republic").key, "semi-presidential");
});
