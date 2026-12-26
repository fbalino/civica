import assert from "node:assert/strict";
import test from "node:test";

import { safeHashId } from "./hash";

test("safeHashId decodes valid hashes and returns empty string on broken escapes", () => {
  assert.equal(safeHashId("#sec-1"), "sec-1");
  assert.equal(safeHashId("#foo%20bar"), "foo bar");
  assert.equal(safeHashId("#caf%C3%A9"), "café");
  assert.equal(safeHashId("sec-2"), "sec-2");
  assert.equal(safeHashId("#"), "");
  assert.equal(safeHashId(""), "");
  assert.equal(safeHashId("#%E0%A4%A"), "");
  assert.equal(safeHashId("#100%"), "");
  assert.equal(safeHashId("%ZZ"), "");
});
