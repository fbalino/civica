import assert from "node:assert/strict";
import test from "node:test";

import { pgliteTemplate } from "./pglite-template";

test("each database starts from the schema and keeps its writes to itself", async () => {
  const createDatabase = pgliteTemplate(
    "CREATE TABLE notes (body text NOT NULL); INSERT INTO notes VALUES ('seed');",
  );
  const [first, second] = [await createDatabase(), await createDatabase()];
  try {
    await first.exec("INSERT INTO notes VALUES ('first only'); ALTER TABLE notes ADD extra text;");
    const seen = await second.query("SELECT * FROM notes");
    assert.deepEqual(seen.rows, [{ body: "seed" }]);
    const later = await createDatabase();
    assert.deepEqual((await later.query("SELECT * FROM notes")).rows, [{ body: "seed" }]);
    await later.close();
  } finally {
    await Promise.all([first.close(), second.close()]);
  }
});
