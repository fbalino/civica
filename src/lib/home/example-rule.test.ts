import assert from "node:assert/strict";
import test from "node:test";

import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { countStatesByRegion, groupConstitutionEras, pickDisagreementExample, spreadPercent } from "./example-rule";

function makePanel(opts: { rows: number; differs: boolean; spreadAmount?: string }): FactSourcePanel {
  return {
    rows: Array.from({ length: opts.rows }, (_, i) => ({ id: `r${i}` })),
    comparison: {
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

test("countStatesByRegion maps continents into the five canonical regions, largest first", () => {
  const counts = countStatesByRegion([
    { continent: "Africa" },
    { continent: "Africa" },
    { continent: "North America" },
    { continent: "South America" },
    { continent: "Asia" },
    { continent: null },
  ]);
  assert.deepEqual(counts, [
    { region: "Africa", count: 2 },
    { region: "Americas", count: 2 },
    { region: "Asia", count: 1 },
  ]);
});

test("groupConstitutionEras splits indexed constitutions into modern, postwar, and earlier", () => {
  assert.deepEqual(
    groupConstitutionEras([{ year: 2010 }, { year: 1990 }, { year: 1978 }, { year: 1949 }, { year: null }]),
    { modern: 2, postwar: 1, earlier: 1, dated: 4, total: 5 },
  );
});
