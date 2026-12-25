import assert from "node:assert/strict";
import { test } from "node:test";

import type { PublicDisputeRow } from "@/lib/db/queries-data-disputes";
import { getFactKey } from "@/lib/factbook/reconcile/fact-keys";
import { resolveFromRows } from "@/lib/factbook/reconcile/resolver";
import type { FactRow, ResolverOutput } from "@/lib/factbook/reconcile/types";
import { actionWords, changeWords, KINDS, noteWords, OUTCOMES, outcomeWords, pairToShow } from "./outcomes";
import { pairWords, raisedWords, shownWords, sideWords } from "./words";

const RAISED = "2026-05-06T00:00:00Z";
const CODE = /[a-z]_[a-z]|\bcron\b|\bstale\b|§/;
const side = (over: object) => ({ id: "x", sourceId: "imf_weo", factValue: null, factValueNumeric: 769.4, factUnit: "usd_billions", factYear: 2031, asOf: null, ...over });

const row = (id: string, sourceId: string, factKey: string, over: Partial<FactRow> = {}): FactRow => ({
  id, jurisdictionId: "sample", factKey, factGroup: getFactKey(factKey)!.group, category: "x", sourceId, sourceUrl: null, wikidataQid: null, wikidataPid: null, wikidataRank: null,
  references: [{ url: "https://www.worldbank.org/" }], factValue: null, factValueNumeric: null, factUnit: null, factYear: 2024, valueJson: null, asOf: "2024-01-01", dataVintageYear: null,
  retrievedAt: "2026-01-01T00:00:00Z", upstreamVintageLabel: null, methodologyVersion: "v0.3-beta", status: "active", statusReason: null, sourceNote: null, valueType: "measured", growthMethodology: null, ...over,
});
const resolve = (factKey: string, rows: FactRow[]): ResolverOutput => ({ jurisdictionId: "sample", jurisdictionIso3: null, factKey, isDisputed: false, ...resolveFromRows(rows, getFactKey(factKey)!, null) });

test("each side is a publisher, a value in the fact's own unit, and a year", () => {
  const words = sideWords(side({ sourceId: "cia_factbook", factYear: 2024 }), "gdp_nominal_usd_billions", RAISED);
  assert.equal(words.publisher, "CIA World Factbook");
  assert.match(words.value, /^\$769\.4 billion$/);
  assert.equal(words.when, "2024");
  assert.doesNotMatch(JSON.stringify(words), CODE);
});

test("a year after the conflict was raised is called a forecast", () => {
  assert.equal(sideWords(side({}), "gdp_nominal_usd_billions", RAISED).when, "forecast for 2031");
  assert.equal(sideWords(side({ factYear: null, asOf: "2025-12-31" }), "gdp_nominal_usd_billions", RAISED).when, "2025");
});

test("the record itself says whether it is a forecast, and whether the site shows it", () => {
  const output = resolve("population_total", [
    row("wb", "world_bank", "population_total", { factValueNumeric: 36_282, asOf: "2025-01-01", factYear: 2025 }),
    row("imf", "imf_weo", "population_total", { factValueNumeric: 33_000, factYear: 2026, asOf: "2026-01-01", valueType: "projected" }),
  ]);
  const imf = sideWords(side({ id: "imf", factValueNumeric: 33_000, factYear: 2026 }), "population_total", RAISED, output);
  assert.deepEqual([imf.when, imf.shown], ["forecast for 2026", false]);
  const wb = sideWords(side({ id: "wb", sourceId: "world_bank", factValueNumeric: 36_282, factYear: 2025 }), "population_total", RAISED, output);
  assert.deepEqual([wb.when, wb.shown], ["2025", true]);
  assert.deepEqual(shownWords("population_total", output), wb);
  assert.equal(shownWords("population_total", undefined), null);
});

test("a record that is gone says so instead of leaving a dash", () => {
  const words = sideWords(null, "population_total", RAISED);
  assert.deepEqual([words.publisher, words.value, words.when, words.shown], ["Record not kept", "No value", null, false]);
});

test("every reason the resolver writes is told in words, with the figures of that day", () => {
  const cases: [string, FactRow[], RegExp][] = [
    ["population_total", [row("cia", "cia_factbook", "population_total", { factValue: "82,011 (2024 est.)", factValueNumeric: 82_011 }), row("wb", "world_bank", "population_total", { factValue: "37548", factValueNumeric: 37_548, asOf: "2025-01-01" })], /^The World Bank gave 37,548 and the Factbook 82,011 \(2024 est\.\), further apart than the limit set for this fact\.$/],
    ["population_total", [row("cia", "cia_factbook", "population_total", { factValueNumeric: 9e12 })], /^The figure was outside the range this fact can take\.$/],
    ["capital", [row("cia", "cia_factbook", "capital", { factValue: "Sampleton" }), row("wd", "wikidata", "capital", { factValue: "Old Sampleton", wikidataRank: "preferred" })], /^The Factbook has “Sampleton” and Wikidata “Old Sampleton”\./],
    ["electoral_system", [row("cia", "cia_factbook", "electoral_system", { factValue: "One" }), row("wd", "wikidata", "electoral_system", { factValue: "Two" })], /^Wikidata describes this another way\./],
  ];
  const kinds = new Set<string>();
  for (const [factKey, rows, expected] of cases) {
    const [proposed] = resolve(factKey, rows).proposedDisputes;
    assert.ok(proposed, `${factKey}: the resolver raised nothing`);
    kinds.add(proposed.kind);
    const words = raisedWords({ description: proposed.description, disputeKind: proposed.kind, factKey });
    assert.match(words ?? "", expected);
    assert.doesNotMatch(words!, CODE);
  }
  assert.deepEqual([...kinds].sort(), ["group_a_override", "group_c_override", "material_error", "plausibility_envelope"]);
  // A raw figure is written in the fact's unit, and an unknown note for operators is not printed.
  assert.match(
    raisedWords({ description: "Material-error rejection: 769412868.639492 from world_bank differs from $10.52 billion (2020 est.) (cia_factbook) beyond the per-fact threshold.", disputeKind: "material_error", factKey: "imports_goods_services_usd" })!,
    /^The World Bank gave \$769\.4 million and the Factbook \$10\.52 billion \(2020 est\.\)/,
  );
  assert.equal(raisedWords({ description: "some_new_code happened", disputeKind: "material_error", factKey: "population_total" }), null);
  assert.equal(raisedWords({ description: "The census says otherwise.", disputeKind: "public_correction", factKey: "population_total" }), "The census says otherwise.");
});

test("every outcome names what was kept, and never a side by letter", () => {
  const sides = { a: { said: "the Factbook" }, b: { said: "the World Bank" } };
  const expected: Record<string, RegExp> = {
    resolved_a_wins: /kept the Factbook’s figure and set aside the World Bank’s\.$/,
    resolved_b_wins: /kept the World Bank’s figure and set aside the Factbook’s\.$/,
    resolved_held: /changed nothing/,
    resolved_auto_stale: /^Closed automatically\..*no longer raises it\.$/,
    rejected_invalid: /rejected it as invalid/,
  };
  assert.deepEqual(Object.keys(OUTCOMES).sort(), Object.keys(expected).sort());
  for (const [status, words] of Object.entries(expected)) {
    const text = outcomeWords(status, sides);
    assert.match(text, words);
    assert.doesNotMatch(text, /\b[AB]\b wins|Held|_/);
  }
  assert.doesNotMatch(outcomeWords("resolved_some_day", sides), /_/);
});

test("the audit history has no codes", () => {
  const sides = { a: { said: "the Factbook" }, b: { said: "the World Bank" } };
  assert.equal(changeWords("open", "resolved_b_wins", sides), "Open, then the World Bank’s figure kept");
  assert.equal(changeWords("open", "resolved_auto_stale", sides), "Open, then closed automatically");
  assert.equal(changeWords(null, null, sides), "No change of state");
  for (const action of ["reviewer_decision", "auto_resolve_stale", "reopen", "resolver_recompute", "methodology_version_bump", "sync_rejected", "sync_admitted", "new_code"]) assert.doesNotMatch(actionWords(action), CODE);
  assert.equal(noteWords("resolver no longer emits this dispute under current methodology"), "The resolver no longer raises it.");
  assert.equal(noteWords("The census is newer."), "The census is newer.");
  assert.equal(noteWords(null), "None");
  for (const kind of Object.values(KINDS)) assert.doesNotMatch(kind, CODE);
});

test("the closed row speaks for an open pair, then for one a person settled, then for one that closed itself", () => {
  const pair = (id: string, statusBucket: PublicDisputeRow["statusBucket"], reviewerNotes: string | null = null) => ({ id, statusBucket, reviewerNotes }) as PublicDisputeRow;
  const [auto, held, noted, open] = [pair("auto", "auto_resolved"), pair("held", "resolved"), pair("noted", "resolved", "Because."), pair("open", "open")];
  assert.equal(pairToShow([auto]).id, "auto");
  assert.equal(pairToShow([auto, held]).id, "held");
  assert.equal(pairToShow([auto, held, noted]).id, "noted");
  assert.equal(pairToShow([auto, noted, open]).id, "open");
});

test("a pair of publishers is named for the filter", () => {
  assert.equal(pairWords("cia_factbook|imf_weo"), "CIA World Factbook and IMF");
  assert.equal(pairWords("cia_factbook|"), "CIA World Factbook alone");
  assert.equal(pairWords("|"), "Records no longer kept");
});
