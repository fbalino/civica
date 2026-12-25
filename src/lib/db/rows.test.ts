import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";

import { parseRows, resultRows } from "./rows";

test("raw rows are read from either driver result shape", () => {
  const rows = [{ id: "a" }];
  assert.deepEqual(resultRows({ rows }), rows);
  assert.deepEqual(resultRows(rows), rows);
  assert.deepEqual(resultRows({}), []);
  assert.deepEqual(resultRows(null), []);
});

test("a renamed SQL column fails instead of becoming undefined", () => {
  const schema = z.object({ country_slug: z.string() });
  assert.deepEqual(parseRows({ rows: [{ country_slug: "uruguay" }] }, schema), [
    { country_slug: "uruguay" },
  ]);
  assert.throws(() => parseRows({ rows: [{ slug: "uruguay" }] }, schema));
});
