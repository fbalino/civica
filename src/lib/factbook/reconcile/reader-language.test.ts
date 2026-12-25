import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { SOURCE_LABELS } from "./api";
import { factFormat, factTitle } from "./fact-format";
import { FACT_KEYS as REGISTRY, getFactKey } from "./fact-keys";
import { buildFactSourcePanel } from "./fact-panel-model";
import {
  CHOICE_RULES,
  CHOICES_BY_REASON,
  editionWords,
  familyWords,
  GUARD_OUTCOMES,
  PUBLISHER_IDS,
  publisherWords,
  RELATIONSHIPS,
  STEP_TITLES,
  STEPS_IN_BRIEF,
  UNUSED_RECORDS,
  unusedRecordWords,
} from "./reader-language";
import { resolverFixtures } from "./reader-language.fixtures";
import { resolveFromRows } from "./resolver";
import { resolveSourceLineage } from "./source-independence";

const FACT_KEYS = Object.values(REGISTRY);
const resolver = readFileSync(new URL("./resolver.ts", import.meta.url), "utf8");
const types = readFileSync(new URL("./types.ts", import.meta.url), "utf8");
/** The members of a string union, read from its declaration. */
const members = (name: string) => {
  const body = types.match(new RegExp(`export type ${name} =([^;]+);`))![1].replace(/\/\*[\s\S]*?\*\//g, "");
  return [...body.matchAll(/"([a-z_]+)"/g)].map((match) => match[1]).sort();
};

test("every code the resolver stores has words", () => {
  assert.deepEqual(Object.keys(CHOICES_BY_REASON).sort(), members("DecisionReason"));
  assert.deepEqual(Object.keys(STEP_TITLES).sort(), members("DecisionTraceCode"));
  assert.deepEqual([...Object.keys(UNUSED_RECORDS), "active"].sort(), members("FactRowStatus"));
  assert.deepEqual([...new Set(Object.values(CHOICES_BY_REASON).flat())].sort(), Object.keys(CHOICE_RULES).sort());
  const guards = resolver.match(/materialErrors\.length > 0 \? "(\w+)" : "(\w+)"/)!.slice(1);
  assert.deepEqual(Object.keys(GUARD_OUTCOMES).sort(), guards.sort());
});

test("the rule in brief has the resolver's six steps, in its order", () => {
  const trace = resolver.slice(resolver.indexOf("function buildDecisionTrace"));
  const inOrder = Object.keys(STEP_TITLES).sort((a, b) => trace.indexOf(`code: "${a}"`) - trace.indexOf(`code: "${b}"`));
  assert.deepEqual(STEPS_IN_BRIEF.map(({ code }) => code), inOrder);
});

test("every publisher and every producing family has a name", () => {
  assert.deepEqual(Object.keys(SOURCE_LABELS).filter((id) => !PUBLISHER_IDS.includes(id)), []);
  const unnamed = new Set<string>();
  for (const sourceId of PUBLISHER_IDS) {
    for (const { key } of FACT_KEYS) {
      for (const iso3 of [null, "USA", "GBR", "FRA", "DEU", "CAN", "BRA", "ZAF", "NGA"]) {
        const lineage = resolveSourceLineage({ sourceId, factKey: key, jurisdictionIso3: iso3 });
        assert.ok(RELATIONSHIPS[lineage.relationship]);
        if (lineage.relationship === "republisher" && !familyWords(lineage.familyId)) unnamed.add(lineage.familyId);
      }
    }
  }
  assert.deepEqual([...unnamed], []);
  assert.equal(publisherWords("not_a_source", "A new publisher").name, "A new publisher");
});

test("every fact has a title and a format that prints its unit", () => {
  for (const { key, unit } of FACT_KEYS) {
    assert.doesNotMatch(factTitle(key), /_/);
    if (!unit) continue;
    const format = factFormat(key);
    assert.match(format.value(12), /12/, key);
    assert.ok(getFactKey(key));
  }
  const say = (key: string, value: number) => factFormat(key).value(value);
  assert.equal(say("gdp_ppp_usd_billions", 5715), "$5.715 trillion");
  assert.equal(say("gdp_nominal_usd_billions", 85.28), "$85.3 billion");
  assert.equal(say("gdp_per_capita_usd", 38_315), "$38,315");
  assert.equal(say("current_account_balance_usd", -1.25e9), "−$1.3 billion");
  assert.equal(say("population_growth_rate", -0.004), "0.00%");
  assert.equal(say("inflation_rate", -0.6), "−0.6%");
  assert.equal(say("hdi_score", 0.862), "0.862");
});

test("a card never shows a code, a field key, or the resolver's own words", () => {
  const internal = /[a-z]+_[a-z]+|\bpartition|\bguards?\b|\bcanonical\b|producing family|\bGroup [ABC]\b|\bincumbent\b|\benvelope\b|\bundefined\b|\bNaN\b|\bnull\b/i;
  let sentences = 0;
  for (const { factKey, rows, iso3 } of resolverFixtures()) {
    const output = resolveFromRows(rows, getFactKey(factKey)!, iso3);
    const panel = buildFactSourcePanel(factKey, { jurisdictionId: "sample", jurisdictionIso3: iso3, factKey, isDisputed: false, ...output });
    const said = [
      panel.comparison.title,
      panel.comparison.choice.sentence,
      ...panel.comparison.steps.flatMap((step) => [step.title, step.sentence]),
      ...panel.rows.flatMap((row) => [row.publisher, row.when, row.display, row.remark ?? "", row.edition ?? ""]),
    ];
    for (const text of said) assert.doesNotMatch(text, internal, `${factKey}: ${text}`);
    for (const sentence of [panel.comparison.choice.sentence, ...panel.comparison.steps.map((step) => step.sentence)]) {
      assert.match(sentence, /^[\p{Lu}\d“].*\.$/u, sentence);
      sentences += 1;
    }
  }
  assert.ok(sentences > 300, `only ${sentences} sentences`);
});

test("a reviewer's note never reaches a reader", () => {
  const format = (value: number) => String(value);
  assert.equal(unusedRecordWords("rejected", "country_mismatch: XYZ", format), UNUSED_RECORDS.rejected);
  assert.equal(unusedRecordWords("demoted", "demoted_by_dispute_7", format), UNUSED_RECORDS.demoted);
  assert.equal(unusedRecordWords("active", null, format), "The publisher gives no value");
});

test("editions read as names", () => {
  assert.equal(editionWords("CIA Factbook 2026-01-frozen"), "archived edition of January 2026");
  assert.equal(editionWords("IMF WEO 2026 April"), "World Economic Outlook, April 2026");
  assert.equal(editionWords("An edition nobody listed"), "An edition nobody listed");
  assert.equal(editionWords(null), null);
});
