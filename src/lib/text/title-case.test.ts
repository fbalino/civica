import assert from "node:assert/strict";
import test from "node:test";

import { titleCaseTitle } from "./title-case";

test("a title gets its capitals, and a number in it keeps its ending", () => {
  assert.equal(titleCaseTitle("monarch of the United Kingdom"), "Monarch of the United Kingdom");
  assert.equal(titleCaseTitle("French co-prince of Andorra"), "French Co-Prince of Andorra");
  assert.equal(titleCaseTitle("vice pres. (2nd)"), "Vice Pres. (2nd)");
});
