import assert from "node:assert/strict";
import test from "node:test";

import { amount, asSet, dated, splitFigure, together } from "./amount";
import { buildAlmanac, leavesInOrder } from "./build";
import { readSection } from "./read";
import { leavesOf, rowOf, type Row } from "./rows";

const text = (value: string) => ({ text: value });
const entryOf = (name: string, value: unknown) => readSection("test", { [name]: value })[0];
const rowFor = (name: string, value: unknown) => rowOf(entryOf(name, value));
const printed = (row: Row) => leavesOf(row).map((leaf) => leaf.text).sort();

test("reads the text, the note beside it, and fields inside fields", () => {
  const [flag, capital] = readSection("government", {
    Flag: { text: "<strong>description: </strong>nine stripes", note: "<strong>note:</strong> adopted 1830" },
    Capital: { name: text("Montevideo"), "time difference": text("UTC-3") },
  });
  assert.deepEqual(flag.leaves.map((leaf) => [leaf.text, leaf.note]), [["Nine stripes", false], ["Adopted 1830", true]]);
  assert.equal(flag.id, "government--flag");
  assert.deepEqual(capital.leaves.map(({ field }) => field), ["name", "time difference"]);
});

test("keeps paragraphs, decodes characters, and uses Civica's name for the Gulf of Mexico", () => {
  const [entry] = readSection("geography", { Coastline: text("Yamand&uacute;<br><br>Gulf of America, 10/27/2024") });
  assert.equal(entry.leaves[0].text, "Yamandú\nGulf of Mexico, October 27, 2024");
});

test("addresses keep their first letter", () => {
  assert.equal(entryOf("Contact", text("montevideo@state.gov")).leaves[0].text, "montevideo@state.gov");
  assert.equal(entryOf("Contact", text("https://example.org")).leaves[0].text, "https://example.org");
});

test("takes a year out only when there is one to take", () => {
  assert.deepEqual(dated("81.4% (2023 est.)"), { text: "81.4%", year: "2023", estimate: true });
  assert.deepEqual(dated("0% (2011 est.) / 18.8% (2012)"), { text: "0% (2011 est.) / 18.8% (2012)", year: null, estimate: false });
});

test("a figure is an amount only when it is the whole value", () => {
  assert.deepEqual(amount("-$2.64 billion"), { value: -2.64e9, unit: "$" });
  assert.deepEqual(amount("9.05 births/1,000 population"), { value: 9.05, unit: "births/1,000 population" });
  for (const packed of ["3-5 years", "18.8% / 0%", "Argentina 541 km", "NA", "1.774 million MONTEVIDEO, 2 million LIMA"]) {
    assert.equal(amount(packed), null, packed);
  }
});

test("a long value splits into a figure and its unit", () => {
  assert.deepEqual(splitFigure("8.5 micrograms per cubic meter"), ["8.5", "micrograms per cubic meter"]);
  assert.deepEqual(splitFigure("August 25, 1825 (from Brazil)"), ["August 25, 1825", "from Brazil"]);
  assert.deepEqual(splitFigure("Cerro Catedral 514 m"), ["Cerro Catedral 514 m", ""]);
});

test("a run of years is one row, oldest first, and its remark stays", () => {
  const row = rowFor("Exports", { "Exports 2024": text("$23.3 billion (2024 est.)"), "Exports 2022": text("$23.5 billion (2022 est.)"), note: "note: in current dollars" });
  assert.equal(row.kind, "series");
  assert.deepEqual(row.kind === "series" && row.points.map(({ year }) => year), [2022, 2024]);
  assert.deepEqual(row.notes.map((leaf) => leaf.text), ["In current dollars"]);
});

test("years in different units are not one run", () => {
  assert.equal(rowFor("Exports", { "Exports 2023": text("$2 billion"), "Exports 2024": text("3% of GDP") }).kind, "set");
});

test("male and female need one unit, and only percentages have a whole", () => {
  const years = rowFor("Median age", { total: text("37.4 years (2025 est.)"), male: text("34.9 years"), female: text("38.2 years") });
  assert.equal(years.kind === "pair" && years.percent, false);
  const share = rowFor("Literacy", { male: text("98%"), female: text("99%") });
  assert.equal(share.kind === "pair" && share.percent && share.total === null, true);
  assert.equal(rowFor("Median age", { male: text("34.9 years"), female: text("NA") }).kind, "set");
});

test("parts become one bar only when they are parts of one whole", () => {
  const land = rowFor("Land use", {
    "agricultural land": text("81.4% (2023 est.)"),
    "agricultural land: arable land": text("arable land: 12.6% (2023 est.)"),
    forest: text("11.4% (2023 est.)"),
  });
  assert.ok(land.kind === "composition");
  assert.equal(land.within?.leaves[0].text, "12.6% (2023 est.)");
  assert.equal(Math.round(land.rest * 1000), 72);

  const mixedYears = rowFor("Land use", { "agricultural land": text("81.4% (2023 est.)"), forest: text("11.4% (2020 est.)") });
  assert.equal(mixedYears.kind, "amounts");
  const belowZero = rowFor("GDP - composition, by end use", { "household consumption": text("66.8% (2015)"), "imports of goods and services": text("-22.9% (2015)") });
  assert.equal(belowZero.kind, "amounts");
  const tooMuch = rowFor("Land use", { "agricultural land": text("81.4% (2023)"), forest: text("41.4% (2023)") });
  assert.equal(tooMuch.kind, "amounts");
  const severalFigures = rowFor("Land use", { "agricultural land": text("0% (2011) / 18.8% (2012)"), forest: text("2.7% (2011)") });
  assert.equal(severalFigures.kind, "set");
});

test("a list of shares is drawn, and a second list in the same text is not", () => {
  const partners = rowFor("Exports - partners", text("China 21%, Brazil 17% (including Manaus), other 8% (2023)"));
  assert.ok(partners.kind === "composition");
  assert.deepEqual(partners.parts.map(({ name, other }) => [name, other]), [["China", false], ["Brazil", false], ["other", true]]);
  assert.equal(partners.listed?.text, "China 21%, Brazil 17% (including Manaus), other 8% (2023)");
  assert.equal(rowFor("Religions", text("Muslim 60%, Christian 40%, Muslim 55%, Christian 45%")).kind, "text");
});

test("fields read in their natural order, not in the database's", () => {
  const row = rowFor("Executive branch", { cabinet: text("Council"), "chief of state": text("President"), "head of government": text("Prime Minister"), "a new field": text("kept") });
  assert.deepEqual(row.kind === "set" && row.items.map(({ label }) => label), ["Chief of state", "Head of government", "Cabinet", "A new field"]);
});

test("a heading nobody planned for is still printed", () => {
  const almanac = buildAlmanac({ economy: { "Moon rock futures": text("steady") } });
  assert.equal(almanac.subjects[0].themes[0].title, "More from the Factbook");
  assert.equal(almanac.count, 1);
});

test("a subject without a section is named as missing", () => {
  const { subjects, missing } = buildAlmanac({ economy: { Industries: text("cork") }, space: {}, terrorism: null });
  assert.deepEqual(subjects.map(({ id }) => id), ["economy"]);
  assert.equal(missing.length, 12);
  assert.ok(missing.some(({ id, title }) => id === "space" && title === "Space"));
});

test("a heading filed twice is printed once and linked from the other subject", () => {
  const climate = { Climate: text("warm temperate") };
  const { subjects, count } = buildAlmanac({ geography: climate, environment: climate });
  assert.equal(count, 1);
  assert.deepEqual(subjects[1].elsewhere, [{ id: "environment--climate", label: "Climate", href: "#geography--climate", subject: "Geography" }]);
  const differing = buildAlmanac({ geography: climate, environment: { Climate: text("dry") } });
  assert.equal(differing.count, 2);
});

test("water and sanitation say which figure is with an improved source and which without", () => {
  const share = (value: string) => text(`${value}% of population (2022 est.)`);
  // Argentina: the source has no figure for everyone, so the row says so and draws the cities.
  const water = rowFor("Drinking water source", { "unimproved: total": text("total: NA (2020 est.)"), "improved: urban": share("99.8"), "unimproved: urban": share("0.2") });
  assert.deepEqual(water.kind === "access" && [water.groups.map(({ name, value, without }) => [name, value, without?.text]), water.missing.map(({ name }) => name)], [[["Cities", 99.8, "0.2% of population (2022 est.)"]], ["Everyone"]]);
  assert.equal(printed(water).length, 3);
  // Greenland: no improved figure stands beside two of the unimproved ones. Every label then says which of the two it is.
  const sanitation = rowFor("Sanitation facility access", { "improved: total": share("62.5"), "unimproved: rural": share("0"), "unimproved: total": share("37.5"), "unimproved: urban": share("0") });
  assert.deepEqual(sanitation.kind === "set" && sanitation.items.map(({ label }) => label), ["Improved, total", "Unimproved, rural", "Unimproved, total", "Unimproved, urban"]);
});

test("a lead figure moves with its companions, or alone when they are too many", () => {
  const area = { total: text("176,215 sq km"), land: text("175,015 sq km"), water: text("1,200 sq km") };
  const small = buildAlmanac({ geography: { Area: area } }).subjects[0];
  assert.equal(small.lead[0].leaf.text, "176,215 sq km");
  assert.equal(small.themes.length, 0);
  const large = buildAlmanac({ geography: { Area: { ...area, a: text("1"), b: text("2") } } }).subjects[0];
  assert.equal(large.themes[0].columns.flat().length, 1);
});

test("every value is printed exactly once, whatever shape its row takes", () => {
  const sections = {
    geography: { "Land use": { "agricultural land": text("81.4% (2023)"), "agricultural land: arable land": text("12.6% (2023)"), forest: text("11.4% (2023)"), other: text("7.2% (2023)"), note: "rounded" } },
    people_and_society: {
      Population: { total: text("10"), male: text("5"), female: text("5") },
      "Age structure": { "0-14 years": text("40% (male 2/female 2)"), "15-64 years": text("60% (2024 est.) (male 3/female 3)") },
      "Drinking water source": { "improved: total": text("total: 99% of population (2022 est.)"), "unimproved: total": text("total: 1% of population (2022 est.)") },
      Religions: { text: "A 60%, B 40%", note: "census" },
    },
    government: {
      "Legislative branch - lower chamber": { "chamber name": text("House"), "number of seats": text("99") },
      "Legislative branch - upper chamber": { "chamber name": text("Senate"), "percentage of women in chamber": text("32%") },
    },
    economy: { Exports: { "Exports 2023": text("$1 billion"), "Exports 2024": text("$2 billion"), note: "a remark" } },
  };
  const almanac = buildAlmanac(sections);
  const kinds = new Set(almanac.subjects.flatMap(({ lead, features, themes }) => [...lead.map(({ row }) => row), ...features, ...themes.flatMap(({ columns, wide }) => [...columns.flat(), ...wide])].map(({ kind }) => kind)));
  for (const kind of ["composition", "pair", "ages", "access", "table", "series"]) assert.ok(kinds.has(kind as Row["kind"]), kind);

  const ids = almanac.subjects.flatMap(leavesInOrder).map(({ id }) => id);
  const stored = Object.entries({ geography: "geography", people: "people_and_society", government: "government", economy: "economy" })
    .flatMap(([id, section]) => readSection(id, sections[section as keyof typeof sections]))
    .flatMap(({ leaves }) => leaves.map(({ id }) => id));
  assert.deepEqual([...ids].sort(), [...stored].sort());
  assert.equal(new Set(ids).size, ids.length);
});

test("only the latest year of a run is the fact Civica reconciles", () => {
  const { subjects } = buildAlmanac({ economy: { "Public debt": { "Public debt 2022": text("60% of GDP"), "Public debt 2023": text("62% of GDP") } } });
  const row = subjects[0].themes[0].columns[0][0];
  assert.deepEqual(leavesOf(row).map(({ factKey }) => factKey), [undefined, "public_debt_pct_gdp"]);
  assert.deepEqual(printed(row), ["60% of GDP", "62% of GDP"]);
});

test("a number and its unit stay on one line, and the amount is still read from the plain text", () => {
  assert.equal(together("Cerro Catedral 514 m"), "Cerro Catedral 514\u00a0m");
  assert.equal(together("Argentina 541 km; Brazil 1,050 km"), "Argentina 541\u00a0km; Brazil 1,050\u00a0km");
  assert.equal(together("total: 176,215 sq km"), "total: 176,215\u00a0sq\u00a0km");
  assert.equal(together("$2.64 billion"), "$2.64\u00a0billion");
  assert.equal(together("5 members in 3 chambers"), "5 members in 3 chambers");
  assert.deepEqual(amount("$2.64 billion"), { value: 2.64e9, unit: "$" });
});

test("an NA left behind a figure is dropped, and one that stands alone says in words that there is none", () => {
  const read = (value: string) => entryOf("Sample", text(value)).leaves[0].text;
  // As the Factbook writes them for Estonia, the Isle of Man, Nauru and Western Sahara.
  assert.deepEqual(["rural: 100% of population (2022 est.) NA", "total: 0% of population (2022 est.) NA", "5.7% of GDP (2023 est.) NA", "0 kWh NA (2016 est.)"].map(read), ["rural: 100% of population (2022 est.)", "total: 0% of population (2022 est.)", "5.7% of GDP (2023 est.)", "0 kWh (2016 est.)"]);
  // Of a sentence, of a party, and of a field that has nothing else it is a word of the source.
  assert.deepEqual(["5 judges; judge tenure NA", "NA (4); UPP (3)", "NA (2020 est.)"].map(read), ["5 judges; judge tenure NA", "NA (4); UPP (3)", "NA (2020 est.)"]);
  assert.deepEqual([asSet("NA"), asSet("NA (4)")], ["Not available", "NA (4)"]);
  const water = rowFor("Drinking water source", { "improved: rural": text("rural: 100% of population (2022 est.) NA"), "unimproved: rural": text("rural: 0% of population (2022 est.) NA") });
  assert.deepEqual(water.kind === "access" && water.groups.map(({ name, value, without }) => [name, value, without?.text]), [["Countryside", 100, "0% of population (2022 est.)"]]);
});

test("the share of women in a chamber without members says so in its own cell", () => {
  const chamber = (note?: string) => ({ "chamber name": text("House"), "number of seats": text("90 (all directly elected)"), "most recent election date": text("11/20/2022"), "percentage of women in chamber": text("0%"), ...(note ? { note: text(note) } : null) });
  const cells = (government: Record<string, unknown>) => buildAlmanac({ government }).subjects.flatMap(leavesInOrder).filter(({ field }) => field === "percentage of women in chamber").map((leaf) => leaf.text);
  assert.deepEqual(cells({ "Legislative branch - lower chamber": chamber("Parliament was dissolved on 12 September 2025"), "Legislative branch - upper chamber": { ...chamber(), "chamber name": text("Senate") } }), ["0%, the chamber had been dissolved", "0%"]);
});
