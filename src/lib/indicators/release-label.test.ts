import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { readerReleaseLabel, RELEASE_NOT_RECORDED } from "./release-label";

test("the stored migration note never reaches a reader as a release name", () => {
  // The exact text migration 0007 wrote into indicator_history.
  const migration = readFileSync(
    "drizzle/authoritative/0007_slippery_warhawk.sql",
    "utf8",
  );
  const suffix = /upstream_release = h\.source_id \|\| '([^']+)'/.exec(migration)?.[1];
  assert.ok(suffix);
  assert.equal(readerReleaseLabel(`vdem${suffix}`), RELEASE_NOT_RECORDED);
  assert.equal(readerReleaseLabel(null), RELEASE_NOT_RECORDED);
  assert.equal(readerReleaseLabel("CPI 2025 results"), "CPI 2025 results");
});
