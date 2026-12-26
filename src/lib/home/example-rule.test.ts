import assert from "node:assert/strict";
import test from "node:test";

import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { namedDisagreementHeadline, pickDisagreementExample, spreadPercent, withNamedFinding } from "./example-rule";

function makePanel(opts: { rows: number; differs: boolean; spreadAmount?: string; finding?: string; title?: string }): FactSourcePanel {
  return {
    rows: Array.from({ length: opts.rows }, (_, i) => ({ id: `r${i}` })),
    comparison: {
      title: opts.title ?? "Population",
      finding: opts.finding ?? "The two figures printed for 2025 are 3.4% apart",
      differs: opts.differs,
      spread: opts.spreadAmount ? { kind: "apart", amount: opts.spreadAmount } : { kind: "same", year: 2025 },
    },
  } as unknown as FactSourcePanel;
}

test("pickDisagreementExample favours a widely known state with at least 3 sources and the clearest visible gap", () => {
  const picked = pickDisagreementExample([
    { country: { slug: "france" }, panel: makePanel({ rows: 4, differs: true, spreadAmount: "0.2%" }) },
    { country: { slug: "brazil" }, panel: makePanel({ rows: 4, differs: true, spreadAmount: "2.1%" }) },
    { country: { slug: "germany" }, panel: makePanel({ rows: 4, differs: true, spreadAmount: "1.4%" }) },
    { country: { slug: "india" }, panel: makePanel({ rows: 4, differs: true, spreadAmount: "42.0%" }) },
  ]);
  assert.equal(picked?.country.slug, "brazil");
});

test("pickDisagreementExample breaks ties by candidate recognition order and falls back gracefully", () => {
  const tied = pickDisagreementExample([
    { country: { slug: "germany" }, panel: makePanel({ rows: 3, differs: true, spreadAmount: "1.5%" }) },
    { country: { slug: "india" }, panel: makePanel({ rows: 3, differs: true, spreadAmount: "1.5%" }) },
  ]);
  assert.equal(tied?.country.slug, "india");

  const fallback = pickDisagreementExample([
    { country: { slug: "japan" }, panel: makePanel({ rows: 2, differs: true, spreadAmount: "0.3%" }) },
    { country: { slug: "canada" }, panel: makePanel({ rows: 3, differs: false }) },
  ]);
  assert.equal(fallback?.country.slug, "japan");

  assert.equal(pickDisagreementExample([{ country: { slug: "japan" }, panel: makePanel({ rows: 1, differs: false }) }]), null);
});

test("spreadPercent parses percentage spreads and ignores non-percentage spreads", () => {
  assert.equal(spreadPercent(makePanel({ rows: 3, differs: true, spreadAmount: "1.9%" })), 1.9);
  assert.equal(spreadPercent(makePanel({ rows: 3, differs: false })), null);
});

test("namedDisagreementHeadline states the country and fact clearly for standalone display", () => {
  const panel = makePanel({ rows: 4, differs: true, spreadAmount: "3.4%", finding: "The two figures printed for 2025 are 3.4% apart", title: "Population" });
  assert.equal(namedDisagreementHeadline(panel, "Italy"), "Two publishers’ figures for Italy’s population in 2025 are 3.4% apart");
  assert.equal(namedDisagreementHeadline(panel, "United States"), "Two publishers’ figures for United States’ population in 2025 are 3.4% apart");
  assert.equal(withNamedFinding(panel, "Italy").comparison.finding, "Two publishers’ figures for Italy’s population in 2025 are 3.4% apart");
});
