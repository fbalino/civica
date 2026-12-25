import assert from "node:assert/strict";
import test from "node:test";

import { queryHref } from "./query-href";

test("keeps the filters that are set and drops the rest", () => {
  assert.equal(
    queryHref("/admin/pulse-review", { dimension: "rule_of_law", severity: undefined, page: "2" }),
    "/admin/pulse-review?dimension=rule_of_law&page=2",
  );
  assert.equal(queryHref("/admin/messages", { status: undefined }), "/admin/messages");
});
