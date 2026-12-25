import assert from "node:assert/strict";
import test from "node:test";

import { classifyGovernment } from "@/lib/data/government-category";
import { formatGovernmentType, governmentInWords } from "./clean";

test("stored government types keep their full meaning as labels", () => {
  // `jurisdictions.government_type` for France and Romania. Compare once cut it to "Presidential".
  assert.equal(formatGovernmentType("semi_presidential_republic"), "Semi-Presidential Republic");
  // The CIA wording of the same type reads the same way.
  assert.equal(formatGovernmentType("semi-presidential republic"), "Semi-Presidential Republic");
  assert.equal(formatGovernmentType("presidential_republic"), "Presidential Republic");
  assert.equal(formatGovernmentType(null), "");
  assert.equal(classifyGovernment("semi_presidential_republic").key, "semi-presidential");
});

test("a country's opening names its form of government in one line, as the Factbook words it", () => {
  assert.equal(governmentInWords("presidential republic"), "Presidential republic");
  assert.equal(
    governmentInWords("unincorporated organized territory of the US with local self-government; republican form of territorial government"),
    "Unincorporated organized territory of the US with local self-government",
  );
  assert.equal(governmentInWords(null), "");
});
