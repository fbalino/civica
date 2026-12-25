import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { families } from "@/components/charts/sources/records";
import { zFactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { getFactKey } from "./fact-keys";
import { buildFactSourcePanel, factSourceRefOf } from "./fact-panel-model";
import { CHOICES_BY_REASON, PUBLISHER_IDS, type ChoiceCode } from "./reader-language";
import { resolveFromRows } from "./resolver";
import type { FactRow, ResolverOutput } from "./types";

let counter = 0;
function record(sourceId: string, partial: Partial<FactRow> = {}): FactRow {
  counter += 1;
  return {
    id: `row-${counter}`,
    jurisdictionId: "sample",
    factKey: "population_total",
    factGroup: "B",
    category: "demographics",
    sourceId,
    sourceUrl: "https://example.org/a-page",
    wikidataQid: null,
    wikidataPid: null,
    wikidataRank: null,
    // Good enough for the reference check, which only Wikidata has to pass.
    references: [{ url: "https://www.worldbank.org/" }],
    factValue: null,
    factValueNumeric: 1_000_000,
    factUnit: null,
    factYear: 2024,
    valueJson: null,
    asOf: "2024-01-01",
    dataVintageYear: null,
    retrievedAt: "2026-01-01T00:00:00Z",
    upstreamVintageLabel: null,
    methodologyVersion: "v0.3-beta",
    status: "active",
    statusReason: null,
    sourceNote: null,
    valueType: "measured",
    growthMethodology: null,
    ...partial,
  };
}

/** The real resolver, then the panel a reader would open. */
function open(factKey: string, records: FactRow[], iso3: string | null = null) {
  const def = getFactKey(factKey)!;
  const rows = records.map((row) => ({ ...row, factKey, factGroup: def.group }));
  const output: ResolverOutput = {
    jurisdictionId: "sample",
    jurisdictionIso3: iso3,
    factKey,
    isDisputed: false,
    ...resolveFromRows(rows, def, iso3),
  };
  return { output, panel: zFactSourcePanel.parse(buildFactSourcePanel(factKey, output)) };
}
const choice = (factKey: string, records: FactRow[], iso3?: string) => open(factKey, records, iso3 ?? null).panel.comparison.choice;

test("the rule a card names is the rule the resolver applied, for every pair of publishers", () => {
  const wrong: string[] = [];
  let ties = 0;
  for (const factKey of ["population_total", "infant_mortality_per_1000", "unemployment_rate_pct", "gdp_nominal_usd_billions"]) {
    const value = { factValueNumeric: factKey === "population_total" ? 2_000_000 : 10 };
    for (const iso3 of [null, "FRA", "BRA"]) {
      for (const a of PUBLISHER_IDS) {
        for (const b of PUBLISHER_IDS) {
          if (a >= b) continue;
          const { output, panel } = open(factKey, [record(a, value), record(b, value)], iso3);
          const winner = output.canonical!.sourceId;
          const { code } = panel.comparison.choice;
          ties += 1;
          // Equal dates: only the order of publishers can have decided.
          if (code !== "publisher_order" && code !== "alphabetical") wrong.push(`${factKey} ${iso3} ${a}/${b}: ${code}`);
          // Equal rank is the only case the alphabet decides, and then it does.
          if (code === "alphabetical" && winner !== a) wrong.push(`${factKey} ${iso3} ${a}/${b}: ${winner} is not first in the alphabet`);
          // Later data outranks any publisher order.
          const loser = winner === a ? b : a;
          const later = open(factKey, [
            record(winner, value),
            record(loser, { ...value, asOf: "2025-01-01", factYear: 2025 }),
          ], iso3);
          if (later.output.canonical!.sourceId !== loser || later.panel.comparison.choice.code !== "newest") {
            wrong.push(`${factKey} ${iso3} ${a}/${b}: newer ${loser} gives ${later.panel.comparison.choice.code}`);
          }
        }
      }
    }
  }
  assert.ok(ties > 2_000, `only ${ties} pairs`);
  assert.deepEqual(wrong.slice(0, 10), []);
});

test("the order of publishers is the resolver's, branch by branch", () => {
  // What equal dates cannot show: a first name in the alphabet wins either way.
  const source = readFileSync(new URL("./resolver.ts", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("function sourcePrecedenceRank("), source.indexOf("Predicates and helpers"));
  const ranks = [...body.matchAll(/if \((.+?)\) return (\d);/g)].map(([, when, rank]) => `${when} ${rank}`);
  assert.deepEqual(ranks, [
    "isNsoForJurisdiction(row.sourceId, jurisdictionIso3) 0",
    'row.sourceId === "cia_factbook" 5',
    'row.sourceId === "wikidata" 4',
    'row.sourceId === "un_data" 1',
    'lineage.relationship === "originator" 1',
    'lineage.relationship === "republisher" 2',
    'lineage.relationship === "compilation" 3',
  ]);
});

test("rank and alphabet are told apart: a renamed record changes an alphabetical choice only", () => {
  // The UN and the WHO rank equally for infant mortality; un_data comes first.
  assert.equal(choice("infant_mortality_per_1000", [record("un_data", { factValueNumeric: 5.9 }), record("who_gho", { factValueNumeric: 6.2 })]).code, "alphabetical");
  assert.equal(choice("infant_mortality_per_1000", [record("un_data", { factValueNumeric: 5.9 }), record("world_bank", { factValueNumeric: 6.2 })]).code, "publisher_order");
});

test("every choice stays within what its stored reason can mean", () => {
  const cases: [ChoiceCode, string, FactRow[]][] = [
    ["only", "population_total", [record("world_bank")]],
    ["newest", "population_total", [record("world_bank", { asOf: "2025-01-01" }), record("un_data")]],
    ["publisher_order", "population_total", [record("un_data"), record("world_bank")]],
    ["alphabetical", "gdp_nominal_usd_billions", [record("world_bank", { factValueNumeric: 80 }), record("imf_weo", { factValueNumeric: 81 })]],
    ["forecast", "population_total", [record("imf_weo", { valueType: "projected", asOf: "2031-01-01" })]],
    ["held_back", "population_total", [record("cia_factbook"), record("world_bank", { asOf: "2025-01-01", factValueNumeric: 90_000_000 })]],
    [
      "comparable_growth",
      "gdp_real_growth_rate",
      [
        record("world_bank", { factValueNumeric: 2.3, growthMethodology: "annual_yoy" }),
        record("ibge_br", { factValueNumeric: 1.9, asOf: "2024-06-30", growthMethodology: "four_quarter_accumulated_yoy" }),
      ],
    ],
    ["agreement", "capital", [record("cia_factbook", { factValue: "Sampleton", factValueNumeric: null }), record("wikidata", { factValue: "Sampleton", factValueNumeric: null })]],
    ["factbook_fixed", "capital", [record("cia_factbook", { factValue: "Sampleton", factValueNumeric: null }), record("wikidata", { factValue: "Old Sampleton", factValueNumeric: null })]],
    ["factbook_text", "electoral_system", [record("cia_factbook", { factValue: "One", factValueNumeric: null }), record("wikidata", { factValue: "Two", factValueNumeric: null })]],
    ["other_record", "capital", [record("un_data", { factValue: "One", factValueNumeric: null }), record("wikidata", { factValue: "Two", factValueNumeric: null, wikidataRank: "preferred" })]],
    ["none", "population_total", [record("cia_factbook", { factValueNumeric: 9e12 })]],
  ];
  for (const [expected, factKey, records] of cases) {
    const { output, panel } = open(factKey, records);
    assert.equal(panel.comparison.choice.code, expected, `${expected}: ${output.decisionReason}`);
    assert.ok(CHOICES_BY_REASON[output.decisionReason].includes(expected), `${output.decisionReason} cannot mean ${expected}`);
  }
  const tested = new Set(cases.map(([code]) => code));
  const all = new Set(Object.values(CHOICES_BY_REASON).flat());
  // A release that kept only its winners never goes through the resolver again.
  assert.deepEqual([...all].filter((code) => !tested.has(code)), ["legacy"]);
});

test("a release that kept only its winner says so", () => {
  const { output } = open("population_total", [record("world_bank")]);
  const panel = buildFactSourcePanel("population_total", {
    ...output,
    decisionReason: "canonical_only_legacy",
    decisionTrace: [{ code: "canonical_selection", outcome: "canonical_only_legacy_selection", detail: "", sourceIds: [] }],
  });
  assert.match(panel.comparison.choice.sentence, /older release/);
  assert.equal(panel.comparison.steps.length, 1);
});

test("an estimate published ahead of its data is explained, not called older", () => {
  const { sentence } = choice("population_total", [
    record("world_bank", { asOf: "2025-01-01" }),
    record("cia_factbook", { asOf: "2025-01-01", dataVintageYear: 2024, factValueNumeric: 1_019_000 }),
  ]);
  assert.equal(sentence, "The newest measurement. The Factbook also prints 2025, but its estimate rests on 2024 data.");
});

test("a publisher repeats another only when the numbers are the same", () => {
  const un = record("un_data", { factValueNumeric: 83.5 });
  assert.match(choice("life_expectancy_years", [un, record("world_bank", { factValueNumeric: 83.5 })]).sentence, /because the World Bank repeats its figure\.$/);
  assert.match(choice("life_expectancy_years", [un, record("world_bank", { factValueNumeric: 83 })]).sentence, /because the World Bank publishes other producers’ figures\.$/);
  assert.match(choice("life_expectancy_years", [un, record("world_bank", { factValueNumeric: 83 }), record("undp_hdi", { factValueNumeric: 83.1 })]).sentence, /because UNDP and the World Bank publish other producers’ figures\.$/);
});

test("a single measurement is called the only one held just when the Factbook is among the records", () => {
  assert.equal(choice("population_total", [record("cia_factbook")]).sentence, "The only measurement Civica holds.");
  assert.equal(choice("population_total", [record("world_bank")]).sentence, "The only measurement in this comparison.");
});

test("a gap compares measurements printed for the year shown, on one basis, after rounding", () => {
  const spread = (factKey: string, records: FactRow[]) => open(factKey, records).panel.comparison.spread;
  const shown = record("world_bank", { asOf: "2025-01-01" });

  const apart = spread("population_total", [shown, record("cia_factbook", { asOf: "2025-01-01", dataVintageYear: 2024, factValueNumeric: 1_019_000 }), record("un_data")]);
  assert.deepEqual([apart.kind, apart.amount, apart.year, apart.count], ["apart", "1.9%", 2025, 2]);

  assert.equal(spread("population_total", [shown, record("un_data")]).kind, "years");
  assert.equal(spread("population_total", [shown, record("imf_weo", { asOf: "2031-01-01", valueType: "projected" })]).kind, "alone");
  assert.equal(spread("birth_rate", [record("un_data", { factValueNumeric: 9.83 }), record("world_bank", { factValueNumeric: 9.84 })]).kind, "same");
  assert.equal(spread("life_expectancy_years", [record("un_data", { factValueNumeric: 78.29 }), record("cia_factbook", { factValueNumeric: 78.9 })]).amount, "0.6 years");
  assert.equal(spread("urbanization_rate", [record("world_bank", { factValueNumeric: 7.5 }), record("cia_factbook", { factValueNumeric: 8.5 })]).amount, "1.0 points");
  // Other ages, other levels of government, households and not people: no gap is drawn between them.
  assert.equal(spread("unemployment_rate_pct", [record("ilo_ilostat", { factValueNumeric: 7.5 }), record("eurostat", { factValueNumeric: 8.5 })]).kind, "basis");
  assert.equal(spread("public_debt_pct_gdp", [record("world_bank", { factValueNumeric: 60 }), record("oecd_stat", { factValueNumeric: 90 })]).kind, "basis");
  assert.equal(spread("internet_users_pct", [record("world_bank", { factValueNumeric: 94.7 }), record("us_census", { factValueNumeric: 96.6 })]).kind, "basis");
  // Dollars of another year are another measure.
  assert.equal(spread("gdp_per_capita_usd", [record("world_bank", { factValueNumeric: 38_315 }), record("cia_factbook", { factValueNumeric: 32_000 })]).kind, "basis");
  assert.equal(spread("capital", [record("cia_factbook", { factValue: "A", factValueNumeric: null }), record("wikidata", { factValue: "B", factValueNumeric: null })]).kind, "words");
});

test("equal numbers are called identical, and only rounded ones the same after rounding", () => {
  const finding = (a: number, b: number) =>
    open("inflation_rate", [record("insee_fr", { factValueNumeric: a, asOf: "2025-01-01" }), record("world_bank", { factValueNumeric: b, asOf: "2025-01-01" })], "FRA").panel.comparison.finding;
  assert.equal(finding(3.9, 3.9), "The two figures printed for 2025 are identical");
  assert.equal(finding(3.9, 3.88), "The two figures printed for 2025 are the same after rounding");
});

test("a publisher that names only the year is not said to be earlier", () => {
  const named = { asOf: "2026-07-01", factValueNumeric: 214_211_951 };
  const onlyYear = { asOf: "2026-01-01", factValueNumeric: 214_211_951 };
  assert.equal(
    choice("population_total", [record("wikidata", named), record("ibge_br", onlyYear), record("world_bank", { asOf: "2025-01-01" })], "BRA").sentence,
    "The newest measurement. IBGE also has 2026 but gives only the year, which counts as January 1.",
  );
  // A publisher that names an earlier month is earlier.
  assert.equal(
    choice("population_total", [record("wikidata", named), record("ibge_br", { ...onlyYear, asOf: "2026-03-01" }), record("world_bank", { asOf: "2025-01-01" })], "BRA").sentence,
    "The newest measurement. The others are dated earlier.",
  );
});

test("figures of one producer are never offered as agreement or as two sides", () => {
  const comparison = (rows: FactRow[]) => open("population_total", rows).panel.comparison;
  const same = comparison([record("un_data"), record("world_bank")]);
  assert.equal(same.finding, `Both figures for ${same.spread.year} are the UN’s population figures, so they are one source, not several`);
  assert.match(same.summary, /^2 sources, both \d{4} figures from one producer$/);
  const apart = comparison([record("un_data"), record("world_bank", { factValueNumeric: 90_000_000 })]);
  // The World Bank repeats the UN for most countries and takes national figures for the rest: another number is not the UN's.
  assert.match(apart.finding, /^The two figures printed for \d{4} are .+ apart$/);
  // A compilation does not say where its figure is from, so nothing is claimed about it.
  assert.doesNotMatch(comparison([record("un_data"), record("cia_factbook")]).finding, /one source|estimates/);
});

test("a newer figure is said to have failed a check only when the trace has the failure", () => {
  const { output, panel } = open("population_total", [record("cia_factbook"), record("world_bank", { asOf: "2025-01-01", factValueNumeric: 90_000_000 })]);
  assert.ok(output.decisionTrace.some(({ outcome }) => outcome === "challenger_rejected"));
  assert.match(panel.comparison.choice.sentence, /did not pass a check/);
  const quiet = buildFactSourcePanel("population_total", { ...output, decisionTrace: output.decisionTrace.map((step) => (step.outcome === "challenger_rejected" ? { ...step, outcome: "guards_passed" } : step)) });
  assert.doesNotMatch(quiet.comparison.choice.sentence, /did not pass a check/);
  assert.match(quiet.comparison.choice.sentence, /newer figure from the World Bank/);
});

test("the mark on the page and the card say the same", () => {
  const records = [record("world_bank", { asOf: "2025-01-01" }), record("cia_factbook", { asOf: "2025-01-01", dataVintageYear: 2024, factValueNumeric: 1_019_000 })];
  const { output, panel } = open("population_total", records);
  assert.equal(factSourceRefOf(output).differs, true);
  assert.equal(panel.comparison.differs, true);
  assert.equal(factSourceRefOf(output).when, "2025");
  assert.equal(factSourceRefOf(open("population_total", records.slice(0, 1)).output).differs, false);
});

test("a record the resolver does not use is kept, explained, and left out of the count and the gap", () => {
  const { panel } = open("population_total", [
    record("world_bank"),
    record("un_data", { status: "demoted", statusReason: "demoted_by_dispute_42", factValueNumeric: 1_500_000 }),
    record("cia_factbook", { status: "rejected", statusReason: "plausibility_envelope:population_total:9e+12:[0,10000000000]", factValueNumeric: 9_000_000 }),
  ]);
  assert.deepEqual(panel.rows.map((row) => row.role), ["shown", "not_used", "not_used"]);
  assert.equal(panel.comparison.sources, 1);
  assert.equal(panel.comparison.spread.kind, "alone");
  const remarks = Object.fromEntries(panel.rows.map((row) => [row.sourceId, row.remark]));
  assert.equal(remarks.un_data, "A reviewer chose another record");
  assert.equal(remarks.cia_factbook, "Outside the range this fact can take, 0 to 10,000,000,000");
});

test("records from one producer say so, and a compilation is never called independent", () => {
  const { panel } = open("life_expectancy_years", [
    record("un_data", { factValueNumeric: 78.29 }),
    record("world_bank", { factValueNumeric: 78.29 }),
    record("undp_hdi", { factValueNumeric: 78.1, asOf: "2023-01-01" }),
    record("wikidata", { factValueNumeric: 78, asOf: "2022-01-01" }),
  ]);
  assert.deepEqual(
    panel.rows.map((row) => [row.publisher, row.remark]),
    [["United Nations", null], ["World Bank", "Repeats the UN’s figure"], ["UNDP", "Same producer as the UN"], ["Wikidata", null]],
  );
});

test("figures are read as printed, not as the seven digits the number column keeps", () => {
  const { panel } = open("population_total", [
    record("world_bank", { factValue: "341784857", factValueNumeric: 341_784_860, asOf: "2025-01-01" }),
    record("cia_factbook", { factValue: "338,016,259 (2025 est.)", factValueNumeric: 338_016_260 }),
    record("imf_weo", { factValue: "347.742", factValueNumeric: 347_742_020, asOf: "2031-01-01", valueType: "projected" }),
  ]);
  assert.deepEqual(
    Object.fromEntries(panel.rows.map((row) => [row.sourceId, row.display])),
    { world_bank: "341,784,857", cia_factbook: "338,016,259", imf_weo: "347,742,000" },
  );
});

test("a coded fact shows its name, never its code", () => {
  const { panel } = open("vdem_row", [record("vdem", { factValue: "Liberal Democracy", factValueNumeric: 9 })]);
  assert.equal(panel.rows[0].display, "Liberal Democracy");
  assert.equal(panel.rows[0].number, null);
});

test("a V-Dem class is dated by its edition, as the maps date it, and never by the day its importer wrote down", () => {
  const { panel } = open("vdem_row", [record("vdem", { factValue: "Liberal Democracy", factValueNumeric: 9, asOf: "2024-03-01", factYear: 2024, upstreamVintageLabel: "V-Dem v14 (via QoG CS Jan26)" })]);
  assert.deepEqual([panel.rows[0].year, panel.rows[0].when], [2022, "2022 or the nearest year with data"]);
});

test("a publisher's name opens a page, and a data file is offered as a file", () => {
  const file = "https://population.un.org/wpp/assets/WPP2024.csv.gz";
  const { panel } = open("population_total", [record("un_data", { sourceUrl: file }), record("cia_factbook", { sourceUrl: "https://www.cia.gov/the-world-factbook/countries/x/" })]);
  const [un, cia] = panel.rows;
  assert.deepEqual([un.pageUrl, un.fileUrl], ["https://population.un.org/wpp/", file]);
  assert.match(cia.pageUrl!, /github\.com\/factbook/);
});

/* ── What a producer calls a projection ─────────────────────────────── */

const WPP = { upstreamVintageLabel: "UN WPP 2024 Revision", asOf: "2024-01-01", factYear: 2024 };
/** Invented figures: the publishers' own may not enter this repository. Only the country decides here. */
const URUGUAY = [
  record("world_bank", { factValueNumeric: 3_100_000, asOf: "2025-01-01", factYear: 2025 }),
  record("un_data", { factValueNumeric: 3_110_000, ...WPP }),
  record("cia_factbook", { factValueNumeric: 3_160_000, asOf: "2025-01-01", factYear: 2025, dataVintageYear: 2024 }),
  record("imf_weo", { factValueNumeric: 3_200_000, asOf: "2031-01-01", factYear: 2031, valueType: "projected" }),
];

test("a UN figure for a year the UN has not estimated is called a projection, also when the World Bank repeats it", () => {
  const { panel } = open("population_total", URUGUAY, "URY");
  const [shown] = panel.rows;
  // Which figure is chosen, and what it counts as, is the resolver's business and stays.
  assert.deepEqual([shown.sourceId, shown.role, shown.isProjected], ["world_bank", "shown", false]);
  assert.equal(shown.projection, "UN projection made in 2024");
  assert.match(panel.comparison.choice.sentence, /^The newest figure, a UN projection made in 2024 that the World Bank repeats\./);
  assert.equal(panel.comparison.steps.find(({ code }) => code === "measurement_partition")?.sentence, "3 figures, 2 of them projections by the UN’s own account, 1 forecast kept apart.");
  assert.doesNotMatch(panel.comparison.choice.sentence, /measurement/);
});

test("where the World Bank takes a national count, nothing calls it the UN's or a projection", () => {
  const { panel } = open("population_total", [record("world_bank", { factValueNumeric: 61_000_000, asOf: "2025-01-01", factYear: 2025 }), record("un_data", { factValueNumeric: 60_000_000, ...WPP })], "FRA");
  assert.equal(panel.rows[0].projection, null);
  assert.equal(panel.rows[0].remark, "From another producer, not the UN’s figure");
  // The drawing joins the records of one producer. It joins these two in Uruguay and not in France.
  const joined = (rows: typeof panel.rows) => families(rows as Parameters<typeof families>[0]).length;
  assert.deepEqual([joined(panel.rows), joined(open("population_total", URUGUAY, "URY").panel.rows)], [0, 1]);
  assert.match(panel.comparison.choice.sentence, /^The newest measurement\./);
  // Birth rates have no list: the same year from both publishers settles it.
  const births = (worldBank: number) => open("birth_rate", [record("world_bank", { factValueNumeric: worldBank }), record("un_data", { factValueNumeric: 9.8, ...WPP })], "FRA").panel.rows.find(({ sourceId }) => sourceId === "world_bank")!.projection;
  assert.deepEqual([births(9.8), births(10.4)], ["UN projection made in 2024", null]);
});

test("the UN's estimates stay estimates, and every revision the adapter can write has its last estimated year", () => {
  const { panel } = open("population_total", [record("un_data", { ...WPP, asOf: "2023-01-01", factYear: 2023 })], "URY");
  assert.equal(panel.rows[0].projection, null);
  const written = readFileSync(new URL("./sync-un-data.ts", import.meta.url), "utf8").match(/const UN_WPP_VINTAGE = "(.+)"/)![1];
  const { panel: later } = open("population_total", [record("un_data", { asOf: "2090-01-01", factYear: 2090, upstreamVintageLabel: written })], "URY");
  assert.ok(later.rows[0].projection, `publisher-projections.ts does not know where the estimates of "${written}" end`);
});

test("an outlook cannot have measured the year it was made in", () => {
  const { panel } = open("gdp_real_growth_rate", [record("imf_weo", { factValueNumeric: 1.1, asOf: "2026-01-01", factYear: 2026, upstreamVintageLabel: "IMF WEO 2026 April" })], "BOL");
  assert.equal(panel.rows[0].projection, "IMF projection made in 2026");
});
