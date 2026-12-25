import assert from "node:assert/strict";
import test from "node:test";

import type { LegislatureChamber } from "@/lib/legislatures/chamber-view";
import { chamberFinding, seatChambers } from "./chambers";
import { comparePath, formsSentence, partnersFor, SUGGESTED_COMPARISONS, type ComparedPlace } from "./compared";
import { COMPARE_MAX_COUNTRIES, COMPARE_MIN_COUNTRIES } from "./load-comparison";
import { comparedMeasures, evidenceFinding, measuresApart, type CountryEvidence } from "./evidence";
import { historyFinding, historyPanels, historyRecords, historyYears, type CountryHistory } from "./history";
import directory from "@/lib/jurisdictions/directory.generated.json";

const place = (slug: string, name: string, color: string): ComparedPlace => ({ id: slug, slug, name, iso2: null, iso3: null, color });
const [arvenia, brask] = [place("arvenia", "Arvenia", "var(--series-1)"), place("brask", "Brask", "var(--series-2)")];

test("the sentence under the title gives every country its own form, or none", () => {
  assert.equal(
    formsSentence([{ name: "Uruguay", form: "Presidential republic" }, { name: "Germany", form: "Federal parliamentary republic" }, { name: "Oman", form: "Absolute monarchy" }]),
    "Uruguay is a presidential republic, Germany a federal parliamentary republic and Oman an absolute monarchy.",
  );
  assert.equal(formsSentence([{ name: "A", form: "Unitary state" }]), "A is a unitary state.");
  assert.equal(formsSentence([{ name: "A", form: "Republic" }, { name: "B", form: "" }]), null);
});

test("every suggested comparison names places in the directory and fits the page", () => {
  const known = new Set(directory.rows.map(({ slug }) => slug));
  for (const { slugs } of SUGGESTED_COMPARISONS) {
    assert.ok(slugs.length >= COMPARE_MIN_COUNTRIES && slugs.length <= COMPARE_MAX_COUNTRIES);
    for (const slug of slugs) assert.ok(known.has(slug), slug);
  }
});

test("a country is never suggested to itself, and its own pair comes first", () => {
  assert.equal(partnersFor("argentina")[0], "uruguay");
  assert.ok(!partnersFor("japan").includes("japan"));
  assert.equal(new Set(partnersFor("chad")).size, 3);
  assert.equal(comparePath(["uruguay", "argentina"]), "/compare?c=uruguay&c=argentina");
  assert.equal(comparePath([]), "/compare");
});

const chamber = (id: string, total: number, parties: [string, number][], withheldReason: string | null = null): LegislatureChamber => ({
  id,
  slot: "lower",
  name: id,
  total,
  parties: parties.map(([name, seats]) => ({ id: `${id}-${name}`, name, seats, color: "#ff0000" })),
  withheldReason,
  governingPartyIds: [],
  source: null,
});
const finding = (one: LegislatureChamber) => chamberFinding(seatChambers([one]).get(one.id)!);

test("a party keeps one colour in both chambers of its country, and no recorded colour is used", () => {
  const chambers = seatChambers([chamber("house", 10, [["Red", 6], ["Blue", 4]]), chamber("senate", 5, [["Blue", 3], ["Red", 2]])]);
  const colors = (id: string) => Object.fromEntries(chambers.get(id)!.parties.map(({ name, color }) => [name, color]));
  assert.deepEqual(colors("house"), colors("senate"));
  assert.deepEqual(colors("house"), { Red: "var(--party-1)", Blue: "var(--party-2)" });
});

test("a chamber without a size is left out instead of drawn at zero", () => {
  assert.equal(seatChambers([chamber("house", 0, [["Red", 6]])]).size, 0);
});

test("who leads a chamber is said only as far as the record goes", () => {
  assert.equal(finding(chamber("h", 99, [["Front", 48], ["National", 51]])), "National holds a majority");
  assert.equal(finding(chamber("h", 99, [["Front", 48], ["National", 29], ["Rest", 22]])), "Front leads, 2 short of a majority");
  assert.equal(finding(chamber("h", 10, [["Front", 4], ["National", 4], ["Rest", 2]])), "Front and National hold as many seats");
  // Half of the seats carry no party: nobody can be called short of anything.
  assert.equal(finding(chamber("h", 248, [["LDP", 39], ["CDP", 22]])), "Parties are on record for 61 of 248 seats");
  assert.equal(finding(chamber("h", 80, [])), "Its parties are not on record");
  assert.equal(finding(chamber("h", 80, [["Front", 40]], "Past and present members are listed together.")), "Its parties are not shown");
});

const interval = (low: number, high: number) => ({ id: "x", label: "x", value: (low + high) / 2, interval: { low, high } });

test("a measure tells countries apart only when no two of their intervals meet", () => {
  assert.deepEqual(measuresApart([{ estimates: [interval(0, 1), interval(2, 3)] }, { estimates: [interval(0, 2), interval(2, 3)] }]), { apart: 1, of: 2 });
  // The first interval reaches past the second into the third.
  assert.deepEqual(measuresApart([{ estimates: [interval(0, 9), interval(1, 2), interval(3, 4)] }]), { apart: 0, of: 1 });
  // One without an interval cannot say.
  assert.deepEqual(measuresApart([{ estimates: [interval(0, 1), { id: "y", label: "y", value: 5 }] }]), { apart: 0, of: 0 });
});

test("a country a publisher leaves out keeps its row and the reason", () => {
  const row = { sourceId: "vdem", indicatorId: "v2x_libdem", value: 0.8, uncertaintyLower: 0.7, uncertaintyUpper: 0.9, missingReason: null, lastSyncAt: null };
  const evidence = [
    { country: arvenia, year: 2024, rows: [row] },
    { country: brask, year: 2024, rows: [{ ...row, value: null, uncertaintyLower: null, uncertaintyUpper: null, missingReason: "source_no_observation_for_jurisdiction_period" }] },
  ] as unknown as CountryEvidence[];
  const [democracy] = comparedMeasures([arvenia, brask], evidence);
  assert.deepEqual(democracy.estimates.map(({ label, value, absence, color }) => [label, value, absence, color]), [
    ["Arvenia", 0.8, undefined, "var(--series-1)"],
    ["Brask", null, "V-Dem publishes no figure for 2024", "var(--series-2)"],
  ]);
  assert.equal(evidenceFinding([arvenia, brask], [democracy]), "Five measures, each on its publisher’s own scale");
  assert.deepEqual(comparedMeasures([arvenia, brask], [null, null]), []);
});

const history = (own: ComparedPlace, points: [number, number][]): CountryHistory => ({
  place: own,
  series: [{ sourceId: "vdem", indicator: "v2x_libdem", points: points.map(([year, value]) => ({ year, value })), lineage: [{ upstreamRelease: "V-Dem v15" }] }] as unknown as CountryHistory["series"],
});

test("history keeps the publisher's own numbers and scale", () => {
  const countries = [history(arvenia, [[1975, 0.04], [2000, 0.7], [2025, 0.79]]), history(brask, [[2000, 0.8], [2025, 0.75]])];
  const panels = historyPanels(countries);
  assert.equal(panels.length, 1);
  assert.deepEqual(panels[0].scale.range, [0, 1]);
  assert.deepEqual(panels[0].values.arvenia[0], { year: 1975, value: 0.04 });
  assert.deepEqual(historyYears(panels, "25"), [2000, 2025]);
  assert.deepEqual(historyYears(panels, "all"), [1975, 2025]);
  assert.deepEqual(historyFinding(countries, panels, [1975, 2025]), { change: true, title: "Arvenia moved most on liberal democracy: +0.750 since 1975" });
  assert.deepEqual(historyFinding(countries, panels, [2000, 2025]), { change: true, title: "Arvenia moved most on liberal democracy: +0.090 since 2000" });
  // With one country there is nobody to have moved more than.
  assert.deepEqual(historyFinding(countries.slice(0, 1), panels, [1975, 2025]), { change: false, title: "Liberal democracy, year by year" });
});

test("a country without a series is listed as having none", () => {
  const countries = [history(arvenia, [[1990, 0.1], [2000, 0.2]]), { place: brask, series: [] }];
  assert.deepEqual(historyRecords(countries, historyPanels(countries)).map(({ country, years, breaks, releases }) => [country.name, years, breaks, releases]), [
    ["Arvenia", [1990, 2000], 1, ["V-Dem v15"]],
    ["Brask", [], 0, []],
  ]);
  assert.equal(historyYears([], "50"), null);
});
