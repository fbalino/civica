import assert from "node:assert/strict";
import test from "node:test";

import { fetchAuditEntry, shouldLoadAudit, type AuditCacheEntry } from "./audit-state";

test("audit history transitions to error on rejection and allows retry", async () => {
  const states: AuditCacheEntry[] = [];
  let calls = 0;
  const loader = async () => {
    calls += 1;
    if (calls === 1) throw new Error("network down");
    return [{ id: "a1" }] as never;
  };

  assert.equal(shouldLoadAudit(undefined), true);
  assert.equal(shouldLoadAudit("loading"), false);
  assert.equal(shouldLoadAudit("error"), true);
  assert.equal(shouldLoadAudit([]), false);

  await fetchAuditEntry("d1", loader, (state) => states.push(state), () => true);
  assert.deepEqual(states, ["loading", "error"]);

  await fetchAuditEntry("d1", loader, (state) => states.push(state), () => true);
  assert.deepEqual(states, ["loading", "error", "loading", [{ id: "a1" }]]);
});

test("audit history skips state updates after unmount", async () => {
  let mounted = true;
  const states: AuditCacheEntry[] = [];
  const loader = async () => {
    mounted = false;
    return [{ id: "a1" }] as never;
  };

  await fetchAuditEntry("d1", loader, (state) => states.push(state), () => mounted);
  assert.deepEqual(states, ["loading"]);
});
