import assert from "node:assert/strict";
import test from "node:test";

import type { LegislatureChamber } from "@/lib/legislatures/chamber-view";
import { chamberFinding, seatChambers } from "./chambers";
import { contestOf, latestContests } from "./contests";
import { comparePath, formsSentence, partnersFor, SUGGESTED_COMPARISONS, type ComparedPlace } from "./compared";
import { COMPARE_MAX_COUNTRIES, COMPARE_MIN_COUNTRIES } from "./load-comparison";
import { comparedMeasures, evidenceFinding, evidenceGaps, gapSentences, measuresApart, type CountryEvidence } from "./evidence";
import { comparedSeries, historyFinding, historyPanels, historyRecords, historyYears, yearRun, type CountryHistory } from "./history";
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

const IPU = { id: "ipu_parline", url: null, retrievedAt: null };
const chamber = (id: string, total: number, parties: [string, number][], withheldReason: string | null = null, source: LegislatureChamber["source"] = IPU): LegislatureChamber => ({
  id,
  slot: "lower",
  name: id,
  total,
  parties: parties.map(([name, seats]) => ({ id: `${id}-${name}`, name, seats, color: "#ff0000" })),
  withheldReason,
  governingPartyIds: [],
  source,
});
const finding = (one: LegislatureChamber) => chamberFinding(seatChambers([one]).get(one.id)!);

test("a party keeps one color in both chambers of its country, and no recorded color is used", () => {
  const chambers = seatChambers([chamber("house", 10, [["Red", 6], ["Blue", 4]]), chamber("senate", 5, [["Blue", 3], ["Red", 2]])]);
  const colors = (id: string) => Object.fromEntries(chambers.get(id)!.parties.map(({ name, color }) => [name, color]));
  assert.deepEqual(colors("house"), colors("senate"));
  // Equal shares of their best chamber: the names decide.
  assert.deepEqual(colors("house"), { Blue: "var(--party-1)", Red: "var(--party-2)" });
});

test("a large group of a small chamber keeps a color, and no named party shares one with the leftovers", () => {
  const house = chamber("house", 600, [["A", 200], ["B", 130], ["C", 80], ["D", 60], ["E", 50], ["F", 40], ["G", 20], ["H", 12], ["I", 8]]);
  const council = chamber("council", 69, [["Green-led states", 13], ["Others", 6]]);
  const colors = new Map([...seatChambers([house, council]).values()].flatMap(({ parties }) => parties.map(({ name, color, remainder }) => [name, remainder ? "leftovers" : color])));
  assert.match(colors.get("Green-led states")!, /^var\(--party-\d\)$/);
  assert.equal(colors.get("Others"), "leftovers");
  // Within one chart no two parties share a color until its slots run out: H may take the council's, I has none left.
  assert.equal(colors.get("H"), colors.get("Green-led states"));
  assert.equal(colors.get("I"), "var(--mark)");
});

test("a chamber without a size is left out instead of drawn at zero", () => {
  assert.equal(seatChambers([chamber("house", 0, [["Red", 6]])]).size, 0);
});

test("who leads a chamber is said only as far as the record goes", () => {
  assert.equal(finding(chamber("h", 99, [["Front", 48], ["National", 51]])), "National has a majority");
  assert.equal(finding(chamber("h", 99, [["Front", 48], ["National", 29], ["Rest", 22]])), "Front leads, 2 short of a majority");
  assert.equal(finding(chamber("h", 10, [["Front", 4], ["National", 4], ["Rest", 2]])), "Front and National hold as many seats");
  // Half of the seats carry no party: nobody can be called short of anything.
  assert.equal(finding(chamber("h", 248, [["LDP", 39], ["CDP", 22]])), "Parties are on record for 61 of 248 seats");
  assert.equal(finding(chamber("h", 80, [])), "80 seats");
  assert.equal(finding(chamber("h", 80, [["Front", 40]], "Past and present members are listed together.")), "80 seats");
});

test("delegations, appointees and leftovers are never called a party that leads or wins", () => {
  assert.equal(finding(chamber("shura", 151, [["Appointed Members", 150]])), "150 of 151 seats are appointed");
  // A source's own leftover is the largest row, and still nobody's.
  assert.equal(finding(chamber("h", 329, [["Others", 99], ["Front", 46], ["Law", 184]])), "Law has a majority");
  assert.equal(finding(chamber("h", 329, [["Others", 200], ["Front", 80], ["Law", 49]])), "Front leads, 85 short of a majority");
  const [others] = seatChambers([chamber("h", 10, [["Independents", 6], ["Front", 4]])]).get("h")!.parties;
  assert.deepEqual([others.remainder, others.color], [true, undefined]);
});

test("a party's own abbreviation is kept for the names around an arc", () => {
  const short = ([name]: [string, number]) => seatChambers([chamber("h", 9, [[name, 5]])]).get("h")!.parties[0].short;
  assert.equal(short(["Christian Democratic Union (CDU)", 5]), "CDU");
  assert.equal(short(["Ensemble (presidential majority)", 5]), undefined);
});

const interval = (low: number, high: number) => ({ id: "x", label: "x", value: (low + high) / 2, interval: { low, high } });

test("a measure tells countries apart only when no two of their intervals meet", () => {
  assert.deepEqual(measuresApart([{ estimates: [interval(0, 1), interval(2, 3)] }, { estimates: [interval(0, 2), interval(2, 3)] }]), { apart: 1, of: 2 });
  // The first interval reaches past the second into the third.
  assert.deepEqual(measuresApart([{ estimates: [interval(0, 9), interval(1, 2), interval(3, 4)] }]), { apart: 0, of: 1 });
  // One without an interval cannot say.
  assert.deepEqual(measuresApart([{ estimates: [interval(0, 1), { id: "y", label: "y", value: 5 }] }]), { apart: 0, of: 0 });
});

test("the finding counts the measures with an interval and says so, because one of the five has none", () => {
  const places = [arvenia, brask];
  const measure = (a: [number, number], b?: [number, number]) => ({ estimates: places.map(({ slug, name }, i) => { const [low, high] = [a, b ?? a][i]; return { id: slug, label: name, value: low, ...(b ? { interval: { low, high } } : null) }; }) });
  const finding = (...measures: ReturnType<typeof measure>[]) => evidenceFinding(places, measures as unknown as Parameters<typeof evidenceFinding>[1]);
  const [apart, meeting, without] = [measure([0, 1], [2, 3]), measure([0, 2], [1, 3]), measure([5, 5])];
  assert.equal(finding(apart, apart, without), "2 of the 2 measures with an interval tell Arvenia and Brask apart");
  assert.equal(finding(apart, meeting, without), "1 of the 2 measures with an interval tells Arvenia and Brask apart");
  assert.equal(finding(meeting, meeting, without), "None of the 2 measures with an interval tells Arvenia and Brask apart");
  assert.equal(finding(meeting, without), "The one measure with an interval does not tell Arvenia and Brask apart");
});

test("a country a publisher leaves out keeps its row and the reason", () => {
  const row = { sourceId: "vdem", indicatorId: "v2x_libdem", value: 0.8, uncertaintyLower: 0.7, uncertaintyUpper: 0.9, missingReason: null, lastSyncAt: null };
  const evidence = [
    { country: arvenia, year: 2024, rows: [row] },
    { country: brask, year: 2024, rows: [{ ...row, value: null, uncertaintyLower: null, uncertaintyUpper: null, missingReason: "source_no_observation_for_jurisdiction_period" }, { ...row, sourceId: "worldbank_wgi", indicatorId: "rl.est" }] },
  ] as unknown as CountryEvidence[];
  const [democracy] = comparedMeasures([arvenia, brask], evidence);
  assert.deepEqual(democracy.estimates.map(({ label, value, absence, color, href }) => [label, value, absence, color, href]), [
    ["Arvenia", 0.8, undefined, "var(--series-1)", "/governance-evidence/arvenia"],
    ["Brask", null, "V-Dem publishes no figure for 2024", "var(--series-2)", "/governance-evidence/brask"],
  ]);
  assert.equal(evidenceFinding([arvenia, brask], [democracy]), "Five measures, each on its publisher’s own scale");
  assert.deepEqual(comparedMeasures([arvenia, brask], [null, null]), []);

  // Outside the edition is not the same as unpublished: it is said once, and there is no page to link to.
  const beyond = [arvenia, place("tamm", "Tamm", "var(--series-3)")];
  assert.deepEqual(comparedMeasures(beyond, [evidence[0], null]).map(({ estimates }) => estimates.map(({ label }) => label)), Array.from({ length: 5 }, () => ["Arvenia"]));
  assert.deepEqual(gapSentences(evidenceGaps(beyond, [evidence[0], null])), ["This evidence edition covers sovereign states only, so Tamm is not in it."]);
  const empty = { ...evidence[1], rows: evidence[1]!.rows.slice(0, 1) } as CountryEvidence;
  assert.deepEqual(gapSentences(evidenceGaps([arvenia, brask], [evidence[0], empty])), ["None of the publishers has a figure for Brask in this edition."]);
});

const history = (own: ComparedPlace, points: [number, number][]): CountryHistory => ({
  place: own,
  series: [{ sourceId: "vdem", indicator: "v2x_libdem", ...yearRun(points.map(([year, value]) => ({ year, value }))), releases: ["V-Dem v15"] }],
});

test("history keeps the publisher's own numbers and scale", () => {
  const countries = [history(arvenia, [[1975, 0.04], [2000, 0.7], [2025, 0.79]]), history(brask, [[2000, 0.8], [2025, 0.75]])];
  const panels = historyPanels(countries);
  assert.equal(panels.length, 1);
  assert.deepEqual(panels[0].scale.range, [0, 1]);
  assert.deepEqual(panels[0].values.arvenia[0], { year: 1975, value: 0.04 });
  assert.deepEqual(historyYears(panels, "25"), [2000, 2025]);
  assert.deepEqual(historyYears(panels, "all"), [1975, 2025]);
  // Brask has no value before 2000, so Arvenia's rise from 1975 is not weighed against it.
  const shared = { change: true, title: "Arvenia moved most on liberal democracy: +0.090 from 2000 to 2025" };
  assert.deepEqual(historyFinding(countries, panels, [1975, 2025]), shared);
  assert.deepEqual(historyFinding(countries, panels, [2000, 2025]), shared);
  // Two that moved as far as each other, and years too few to say.
  const level = [history(arvenia, [[2000, 0.5], [2025, 0.6]]), history(brask, [[2000, 0.6], [2025, 0.5]])];
  assert.equal(historyFinding(level, historyPanels(level), [1975, 2025]).change, false);
  const brief = [history(arvenia, [[2000, 0.5], [2002, 0.6]]), history(brask, [[2000, 0.6], [2002, 0.9]])];
  assert.equal(historyFinding(brief, historyPanels(brief), [1975, 2025]).change, false);
  // With one country there is nobody to have moved more than.
  assert.deepEqual(historyFinding(countries.slice(0, 1), panels, [1975, 2025]), { change: false, title: "Liberal democracy, year by year" });
});

test("a year without a value stays empty on its way to the browser, and zero stays a value", () => {
  const points = [{ year: 2003, value: 0.4 }, { year: 2000, value: 0 }];
  assert.deepEqual(yearRun(points), { firstYear: 2000, values: [0, null, null, 0.4] });
  const countries = [history(arvenia, [[2003, 0.4], [2000, 0]])];
  assert.deepEqual(historyPanels(countries)[0].values.arvenia, [{ year: 2000, value: 0 }, { year: 2003, value: 0.4 }]);
});

test("a country without a series is listed as having none", () => {
  const countries = [history(arvenia, [[1990, 0.1], [2000, 0.2]]), { place: brask, series: [] }];
  assert.deepEqual(historyRecords(countries, historyPanels(countries)).map(({ country, years, breaks, releases }) => [country.name, years, breaks, releases]), [
    ["Arvenia", [1990, 2000], 1, ["V-Dem v15"]],
    ["Brask", [], 0, []],
  ]);
  assert.equal(historyYears([], "50"), null);
});

test("an internal note never travels to the browser with a series", () => {
  const stored = [{ sourceId: "vdem", indicator: "v2x_libdem", dimension: "d", points: [], availability: [], lineage: [{ upstreamRelease: "vdem historical series retained before DAT-033", artifactHash: "x" }] }];
  assert.deepEqual(comparedSeries(stored as never), [{ sourceId: "vdem", indicator: "v2x_libdem", firstYear: 0, values: [], releases: ["Publisher release not recorded"] }]);
});

const vote = (id: string, electionDate: string, electionType: string, bodyId: string | null, results = 1, temporalClass = "historical") =>
  ({ election: { id, electionDate, electionType, bodyId }, audit: { temporalClass }, results: Array.from({ length: results }) }) as unknown as Parameters<typeof latestContests>[0][number];

test("votes stand beside each other by what they filled, never by which came last", () => {
  const chambers = [{ id: "house", chamberType: "lower" }, { id: "senate", chamberType: "upper" }];
  const { latest, open } = latestContests(
    [vote("old", "2019-10-27", "legislative", "house"), vote("house", "2024-10-27", "legislative", "house"), vote("senate", "2024-10-27", "legislative", "senate"), vote("bare", "2025-01-01", "legislative", "senate", 0), vote("lost", "2023-01-01", "legislative", "gone"), vote("runoff", "2024-11-24", "Presidential", null)],
    chambers,
  );
  assert.deepEqual(Object.fromEntries(Object.entries(latest).map(([kind, row]) => [kind, row!.election.id])), { lower: "house", upper: "senate", other: "lost", presidency: "runoff" });
  // The day of a later vote is kept, though its result is not on record.
  assert.deepEqual(Object.entries(open).map(([kind, row]) => [kind, row!.election.id]), [["upper", "bare"]]);
  // One chamber, whatever the source calls it, is compared with the lower houses.
  assert.equal(contestOf(vote("x", "2024-01-01", "legislative", "only"), [{ id: "only", chamberType: "unicameral" }]), "lower");
});
