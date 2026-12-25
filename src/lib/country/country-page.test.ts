import assert from "node:assert/strict";
import test from "node:test";

import { chambersOfLegislature, partyIdOf } from "./chambers";
import { electionLines, factbookExpects, nextElections } from "./elections";
import { peopleInWords, placeInWords } from "./sentence";
import { extremes, latestValues, measureSeries, tenYearFinding } from "./evidence";

const party = (name: string, seats: number, color = "var(--party-1)") => ({ id: `${name}-${seats}`, name, seats, color });
const chamber = (name: string, total: number, parties: ReturnType<typeof party>[], withheldReason: string | null = null) => ({ id: name, slot: "lower" as const, name, total, parties, withheldReason, governingPartyIds: [], source: null });

test("a party has one id in both chambers, and a group of members outside parties is no party", () => {
  const chambers = chambersOfLegislature({
    lower: chamber("House", 99, [party("Green List (GL)", 48), party("Independents", 3)]),
    upper: { ...chamber("Senate", 31, [party("Green List (GL)", 16, "#118833")]), slot: "upper" },
  });
  const [green, independents] = chambers[0].parties;
  assert.deepEqual([green.id, green.name, green.short, green.color, independents.remainder], ["green list", "Green List", "GL", undefined, true]);
  assert.deepEqual([chambers[1].parties[0].id, chambers[1].parties[0].color], ["green list", "#118833"]);
  assert.deepEqual([partyIdOf("GL", chambers), partyIdOf("green list", chambers), partyIdOf("XX", chambers), partyIdOf(null, chambers)], ["green list", "green list", null, null]);
});

test("a party named in full in one chamber and shortened in the other is one party, and two parties never become one", () => {
  const ids = (lower: string[], upper: string[]) => chambersOfLegislature({ lower: chamber("House", 99, lower.map((name) => party(name, 9))), upper: { ...chamber("Senate", 31, upper.map((name) => party(name, 9))), slot: "upper" } }).map(({ parties }) => parties.map(({ id }) => id));
  assert.deepEqual(ids(["Sample Green Party", "Labour Party", "Popular Union (PU)"], ["SGP", "Labour", "Partido Unido (PU)"]), [["sample green party", "labour party", "popular union"], ["sample green party", "labour party", "popular union"]]);
  assert.deepEqual(ids(["Popular Party", "People's Party"], ["Patriotic Party"]), [["popular party", "people's party"], ["patriotic party"]]);
  assert.equal(new Set(ids(["Popular Party"], ["Popular", "Popular Party"])[1]).size, 2);
});

test("a chamber without a recorded size is not drawn, and a withheld one keeps its reason", () => {
  assert.deepEqual(chambersOfLegislature({ lower: chamber("House", 0, []), upper: null }), []);
  assert.equal(chambersOfLegislature({ lower: chamber("House", 60, [], "Held back."), upper: null })[0].withheld, "Held back.");
  assert.deepEqual(chambersOfLegislature(null), []);
});

type Row = Parameters<typeof electionLines>[0][number];
const election = (id: string, electionName: string, electionDate: string, temporalClass: string): Row => ({ election: { id, electionName, electionDate, electionType: "legislative", turnoutPercent: null }, audit: { temporalClass } }) as unknown as Row;

test("elections are told apart by what is true of them today", () => {
  const rows = [election("a", "2021 House election", "2021-05-01", "historical"), election("b", "2026 Senate election", "2026-11-03", "source_dated_upcoming"), election("c", "Next House election (estimated)", "2029-05-01", "projection_due"), election("d", "2028 Ardenian presidential election", "2028-11-07", "source_dated_upcoming")];
  const { held, passed, ahead } = electionLines(rows, "Ardenia", "2026-12-25");
  assert.deepEqual([held, passed, ahead].map((lines) => lines.map(({ id }) => id)), [["a"], ["b"], ["d", "c"]]);
  assert.deepEqual(ahead.map(({ name, state }) => [name, state]), [["Presidential election", "dated"], ["House election", "estimate"]]);
  assert.deepEqual(nextElections(ahead).map(({ id }) => id), ["d"]);
});

test("a date somebody gives comes before an estimate for the same year", () => {
  const { ahead } = electionLines([election("estimate", "Next House election", "2027-01-15", "projection_due"), election("dated", "2027 presidential election", "2027-04-18", "source_dated_upcoming")], "Ardenia", "2026-12-25");
  assert.deepEqual(nextElections(ahead).map(({ id }) => id), ["dated"]);
});

test("the Factbook's expectation is dropped once its date is behind", () => {
  const expects = (when: string) => factbookExpects({ "Executive branch": { "expected date of next election": { text: when } } }, "2026-12-25");
  assert.deepEqual(expects("28 October 2029, with a runoff, if needed, on 25 November 2029"), { office: "executive", when: "28 October 2029" });
  assert.deepEqual([expects("October 2026"), expects("2025"), expects("postponed indefinitely")], [null, null, null]);
  assert.equal(expects("2026")?.when, "2026");
});

const years = (from: number, values: readonly number[]) => values.map((value, i) => ({ year: from + i, value }));
const history = (sourceId: string, indicator: string, points: { year: number; value: number }[], nativeMax = 1) => ({ sourceId, indicator, nativeMin: 0, nativeMax, points, availability: [] });

test("ten years are counted after rounding, and a line without them is left out of the count", () => {
  const flat = years(2014, Array(11).fill(0.5));
  const series = measureSeries([history("vdem", "v2x_libdem", years(2014, [0.4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.6])), history("freedom_house", "fh_total_score", flat.map(({ year }) => ({ year, value: 90 + (year - 2014) * 0.01 })), 100), history("undp_hdi", "hdi", years(2022, [0.4, 0.41]))], null);
  assert.equal(tenYearFinding(series), "One of two measures is higher than ten years earlier, one is the same");
  assert.equal(latestValues(series), "V-Dem 0.60 (2024), Freedom House 90 (2024) and UNDP 0.410 (2023)");
  assert.equal(tenYearFinding(measureSeries([history("undp_hdi", "hdi", years(2022, [0.4, 0.41]))], null)), null);
});

test("an interval is drawn only around the figure it was published for", () => {
  const read = (value: number) => {
    const [series] = measureSeries([history("vdem", "v2x_libdem", years(2024, [0.768]))], { year: 2024, rows: [{ sourceId: "vdem", indicatorId: "v2x_libdem", value, uncertaintyLower: value - 0.05, uncertaintyUpper: value + 0.05 }] });
    return [series.values[0].low !== undefined, series.intervalOfOtherEdition];
  };
  assert.deepEqual([read(0.768), read(0.769), read(0.5)], [[true, false], [true, true], [false, false]]);
});

test("the long view names its lowest and highest year, and a short series has none", () => {
  const [long] = measureSeries([history("vdem", "v2x_libdem", years(1950, Array.from({ length: 60 }, (_, i) => (i === 10 ? 0.04 : i === 50 ? 0.85 : 0.5))))], null);
  assert.equal(extremes(long)?.finding, "V-Dem’s index was lowest at 0.04 in 1960 and highest at 0.85 in 2000");
  const [short] = measureSeries([history("vdem", "v2x_libdem", years(2000, [0.1, 0.9]))], null);
  assert.equal(extremes(short), null);
});

test("the opening sentence works without the country's name, and falls back to its status", () => {
  const say = (form: string | null, more: Partial<Parameters<typeof placeInWords>[0]> = {}) => placeInWords({ form, people: "3.4 million", continent: "Asia", capital: "Sample City", status: "UN member state", ...more });
  assert.equal(say("Presidential republic"), "A presidential republic of 3.4 million people in Asia. The capital is Sample City.");
  assert.equal(say("Absolute monarchy", { capital: "Sample, D.C." }), "An absolute monarchy of 3.4 million people in Asia. The capital is Sample, D.C.");
  assert.equal(say("Unitary parliamentary republic (since 1990)", { people: null, continent: null, capital: null }), "A unitary parliamentary republic.");
  for (const form of [null, "In transition", "Theocratic", "Dictatorship, single-party communist state", "Republic of Sample - presidential republic"]) {
    assert.equal(say(form), "A UN member state of 3.4 million people in Asia. The capital is Sample City.", String(form));
  }
  const capital = (printed: string) => say("Republic", { people: null, continent: null, capital: printed }).replace("A republic.", "").trim();
  assert.deepEqual(
    ["Sample (Sampel)", "Alpha (administrative capital); Beta (legislative capital)", "Alpha (political capital), Beta (commercial capital)", "Alpha; note - Beta is the seat of the legislature", "no official capital; offices in Alpha", "Alpha (aka Beta); Gamma is the administrative capital"].map(capital),
    ["The capital is Sample.", "The capitals are Alpha and Beta.", "The capitals are Alpha and Beta.", "The capital is Alpha.", "", "The capital is Alpha."],
  );
  assert.deepEqual([peopleInWords(1_410_000_000), peopleInWords(836_000), peopleInWords(496), peopleInWords(0), peopleInWords(null)], ["1.41 billion", "836,000", "496", null, null]);
});
