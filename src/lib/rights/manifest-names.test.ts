import assert from "node:assert/strict";
import { test } from "node:test";

import { sourceLabel } from "@/lib/data/sources";
import { SOURCE_RIGHTS } from "./manifest";

test("every source in the rights registry has a name a reader can use", () => {
  const unnamed = SOURCE_RIGHTS.map(({ sourceId }) => sourceId).filter((id) => sourceLabel(id) === id);
  assert.deepEqual(unnamed, []);
});
