import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";

import { statedPublisherVintage } from "../publisher-vintage";

test("no hand-typed quarter in a sync adapter reaches a live reader", () => {
  const typedQuarters = globSync("src/lib/factbook/reconcile/sync-*.ts").flatMap(
    (file) =>
      [...readFileSync(file, "utf8").matchAll(/_VINTAGE = "([^"]*20\d{2}Q[1-4])"/g)].map(
        (match) => match[1],
      ),
  );
  assert.ok(typedQuarters.includes("World Bank WDI 2026Q3"));
  for (const label of typedQuarters) {
    assert.equal(statedPublisherVintage(label), null, label);
  }
});

test("real publisher editions keep their names", () => {
  for (const label of [
    "UN WPP 2024 Revision",
    "UNDP HDR 2025",
    "IMF WEO 2026 April",
    "WB Country Classifications FY2026",
    "V-Dem v14 (via QoG CS Jan26)",
  ]) {
    assert.equal(statedPublisherVintage(label), label);
  }
  assert.equal(statedPublisherVintage(null), null);
});
