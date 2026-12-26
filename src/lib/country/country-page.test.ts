import assert from "node:assert/strict";
import test from "node:test";

import { chambersOfLegislature, partyIdOf, sizeGaps } from "./chambers";
import { APPOINTED, electionLines, electionOutlook, entryOvertaken, monthOnly, nextElections, remarkOn, thenInWords, unsettledInWords, votesInWords, votingDays, whyNoNext, type ElectionLine } from "./elections";
import { factbookVotes, partialDate, type FactbookVote } from "./factbook-elections";
import { chambersOf } from "./factbook-government";
import { firstClause } from "./dates";
import { womenInWords } from "./members";
import { peopleInWords, placeInWords } from "./sentence";
import { latestValues, longView, measureSeries, tenYearFinding } from "./evidence";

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
  const { held, passed, ahead } = electionLines(rows, { place: "Ardenia", today: "2026-12-25" });
  assert.deepEqual([held, passed, ahead].map((lines) => lines.map(({ id }) => id)), [["a"], ["b"], ["d", "c"]]);
  assert.deepEqual(ahead.map(({ name, state }) => [name, state]), [["Presidential election", "dated"], ["House election", "estimate"]]);
  assert.deepEqual(nextElections(ahead).map(({ id }) => id), ["d"]);
});

test("a date somebody gives comes before an estimate for the same year", () => {
  const { ahead } = electionLines([election("estimate", "Next House election", "2027-01-15", "projection_due"), election("dated", "2027 presidential election", "2027-04-18", "source_dated_upcoming")], { place: "Ardenia", today: "2026-12-25" });
  assert.equal(nextElections(ahead)[0].id, "dated");
});

test("a vote known by its year is not put after one of the same year, and a month is not given a day", () => {
  const { ahead } = electionLines([election("d", "2029 presidential election", "2029-10-28", "source_dated_upcoming")], { place: "Ardenia", today: "2026-12-25", factbookExpected: [expectation("lower", "House election", "2029-10"), expectation("upper", "Senate election", "2029")] });
  const [first, second] = votingDays(ahead);
  assert.equal(monthOnly(first), "only the month is known for the House election");
  assert.equal(monthOnly(second), null);
  assert.equal(thenInWords(first[0], second), "Also in 2029: Senate election.");
  assert.equal(thenInWords(first[0], [{ ...second[0], date: "2030" }]), "After it: Senate election, 2030.");
});

const expectation = (office: FactbookVote["office"], name: string, date: string, how: string | null = null): FactbookVote => ({ office, name, date, about: null, how, counted: false, whole: false });
const EDITION = "2026-01-23";
const HOUSES = chambersOfLegislature({ lower: chamber("House", 99, []), upper: { ...chamber("Senate", 31, []), slot: "upper" } });
const inHouse = (body: string, name: string, date: string, temporalClass: string): Row => { const row = election(`${name} ${date}`, name, date, temporalClass); return { ...row, election: { ...row.election, bodyId: body } } as Row; };

test("the next election is the earliest from any source, and a published date stands before an estimate for the same body", () => {
  const { ahead } = electionLines([inHouse("House", "2024 House election", "2024-04-19", "historical"), inHouse("House", "Next House election", "2029-04-19", "projection_due")], { place: "Ardenia", today: "2026-12-25", edition: EDITION, chambers: HOUSES, factbookExpected: [expectation("executive", "Presidential election", "2027-07", "indirect"), expectation("lower", "House election", "2029-04")] });
  assert.deepEqual(ahead.map(({ name, date, state }) => [name, date, state]), [["Presidential election", "2027-07", "expected"], ["House election", "2029-04", "expected"]]);
  assert.equal(votesInWords(nextElections(ahead)), "Presidential election (indirect)");
  assert.equal(votesInWords(["Presidential", "Parliamentary", "Senate"].map((name) => ({ ...ahead[0], how: null, name: `${name} election` })), true), "presidential, parliamentary and Senate elections");
});

test("an expectation falls once its office has voted again, and is due once its date is behind", () => {
  const read = (rows: Row[], ...votes: FactbookVote[]) => {
    const { ahead, passed } = electionLines(rows, { place: "Ardenia", today: "2026-12-25", edition: EDITION, chambers: HOUSES, factbookExpected: votes });
    return [ahead.map(({ date }) => date), passed.map(({ date }) => date)];
  };
  const snap = [inHouse("House", "2026 House election", "2026-02-08", "historical"), inHouse("House", "Next House election", "2030-02-08", "projection_due")];
  assert.deepEqual(read(snap, expectation("lower", "House election", "2028-10")), [["2030"], []]);
  assert.deepEqual(read([], expectation("lower", "House election", "2026-09")), [[], ["2026-09"]]);
  // A year without a month is behind from the middle of it, and one that was old in January 2026 is neither due nor ahead.
  assert.deepEqual(read([], expectation("executive", "Presidential election", "2026")), [[], ["2026"]]);
  assert.deepEqual(read([], expectation("lower", "House election", "2025-10")), [[], []]);
  // A season has an end of its own.
  const autumn = (today: string) => electionLines([], { place: "Ardenia", today, edition: EDITION, factbookExpected: [{ ...expectation("executive", "Presidential election", "2026"), about: "fall" }] });
  assert.deepEqual([autumn("2026-10-01").ahead.length, autumn("2026-12-25").passed.length], [1, 1]);
});

const chamberEntry = (fields: Record<string, string>) => Object.fromEntries(Object.entries(fields).map(([field, text]) => [field, { text }]));
const outlookOf = (government: unknown, rows: Row[] = [], today = "2026-12-25", bodies = [{ id: "House", name: "House", chamberType: "lower" }, { id: "Senate", name: "Senate", chamberType: "upper" }]) => electionOutlook({ place: "Ardenia", rows, bodies, government, isOwnState: true, today, edition: EDITION });

test("an expectation nobody has written of since is told as lapsed, until its office votes again", () => {
  const government = { "Legislative branch": chamberEntry({ "legislature name": "House", "number of seats": "31 (directly elected)", "most recent election date": "4/6/2021", "expected date of next election": "2025" }) };
  const { ahead, passed, lapsed, held } = outlookOf(government);
  assert.deepEqual([ahead, passed, lapsed.map(({ name, date, state }) => [name, date, state]), held.map(({ date }) => date)], [[], [], [["House election", "2025", "lapsed"]], ["2021-04-06"]]);
  assert.equal(unsettledInWords({ lapsed, quoted: [] }), "The CIA World Factbook expected the House election in 2025, and no result is on record.");
  // The data tab gives the same reason where it has no next election.
  assert.match(whyNoNext(unsettledInWords({ lapsed, quoted: [] }), []), /^The CIA World Factbook expected the House election in 2025/);
  assert.match(whyNoNext("", held), /^no later date and no estimate/);
  assert.match(whyNoNext("", []), /^no source date and no estimate/);
  assert.equal(remarkOn(lapsed[0]), "expected by the CIA World Factbook, no result on record");
  for (const row of [inHouse("House", "2025 House election", "2025-03-11", "historical"), inHouse("House", "2027 House election", "2027-05-02", "source_dated_upcoming")]) assert.deepEqual(outlookOf(government, [row]).lapsed, []);
  // Some entries date the parliament's vote as the premier's and leave the parliament's own line as it was.
  assert.deepEqual(outlookOf({ ...government, "Executive branch": chamberEntry({ "most recent election date": "21 March 2025" }) }).lapsed, []);
});

test("an executive's vote is answered by whoever took the post since, also where nobody counts it", () => {
  const lapsed = (holder: string) => outlookOf({ "Executive branch": chamberEntry({ "chief of state": holder, "most recent election date": "11 December 2024", "expected date of next election": "December 2025" }) }).lapsed.length;
  assert.deepEqual([lapsed("President Ana SAMPLE (since 1 January 2026)"), lapsed("President Ana SAMPLE (since 1 January 2025)")], [0, 1]);
});

test("words about a vote stand until that vote is held", () => {
  const government = {
    "Executive branch": chamberEntry({ "expected date of next election": "supposed to be held in 2022 or 2023, but the method has still not been defined" }),
    "Legislative branch": chamberEntry({ "legislature name": "House", "most recent election date": "28 December 2025", "expected date of next election": "on 31 July 2025, the government announced that it was preparing for elections to be held in late December 2025" }),
  };
  const texts = (rows: Row[] = []) => outlookOf(government, rows).quoted.map(({ office }) => office);
  assert.deepEqual(texts(), ["executive"]);
  assert.deepEqual(texts([election("p", "2027 Ardenian presidential election", "2026-05-02", "historical")]), []);
  const silent = { "Executive branch": chamberEntry({ "expected date of next election": "NA" }) };
  assert.deepEqual(outlookOf(silent).quoted, []);
});

test("a parliament that lost its seats or its name in the entry keeps the date of its next vote", () => {
  const next = (fields: Record<string, string>) => outlookOf({ "Legislative branch": chamberEntry({ ...fields, "expected date of next election": "April 2028" }) }).ahead.map(({ name, date }) => [name, date]);
  assert.deepEqual(next({}), [["Legislative election", "2028-04"]]);
  assert.deepEqual(next({ "chamber name": "House of Ardenia (Dom)", "number of seats": "200 (all directly elected)" }), [["House of Ardenia election", "2028-04"]]);
  assert.deepEqual(next({ "legislature name": "Parliament (Sabor)" }), [["Parliament election", "2028-04"]]);
});

test("a chamber renewed in parts gets no estimate from the length of a term, and the other one keeps its own", () => {
  const government = {
    "Legislative branch - lower chamber": chamberEntry({ "chamber name": "House", "number of seats": "257 (all directly elected)", "scope of elections": "partial renewal", "term in office": "4 years" }),
    "Legislative branch - upper chamber": chamberEntry({ "chamber name": "Senate", "number of seats": "72 (all directly elected)", "scope of elections": "full renewal", "term in office": "6 years" }),
  };
  const rows = [inHouse("House", "Next House election", "2029-10-26", "projection_due"), inHouse("Senate", "Next Senate election", "2031-10-26", "projection_due")];
  assert.deepEqual(outlookOf(government, rows).ahead.map(({ name, date }) => [name, date]), [["Senate election", "2031"]]);
  // Nor does its term run out.
  assert.deepEqual(outlookOf(government, rows, "2030-01-01").termOver, []);
});

test("a vote for the parliament is not one for the president, and a general election is both where voters choose both", () => {
  const due = (name: string, how: string | null = null) => electionLines([election("x", name, "2026-10-04", "source_dated_upcoming")], { place: "Ardenia", today: "2026-12-25", edition: EDITION, chambers: HOUSES, factbookExpected: [expectation("executive", "Presidential election", "2026-10-04", how), expectation("lower", "House election", "2026-10")] }).passed.map((line) => line.name).sort();
  assert.deepEqual(due("2026 Ardenian parliamentary election"), ["Parliamentary election", "Presidential election"]);
  assert.deepEqual(due("2026 Ardenian general election"), ["General election"]);
  assert.deepEqual(due("2026 Ardenian general election", "indirect"), ["General election", "Presidential election"]);
});

test("a dated vote for the whole parliament is the one the Factbook lists chamber by chamber", () => {
  const { ahead } = electionLines([election("x", "2027 Ardenian legislative election", "2027-11-30", "source_dated_upcoming")], { place: "Ardenia", today: "2026-12-25", edition: EDITION, chambers: HOUSES, factbookExpected: [expectation("lower", "House election", "2027-11"), expectation("upper", "Senate election", "2027-11")] });
  assert.deepEqual(ahead.map(({ name, date, factbook }) => [name, date, factbook?.date]), [["Legislative election", "2027-11-30", "2027-11"]]);
});

test("a body filled on the day the Factbook gives an appointed one is that body, whatever either calls it", () => {
  const government = { "Legislative branch": chamberEntry({ "legislature name": "Advisory Council", "number of seats": "194 (all appointed)", "most recent election date": "1 May 2025" }) };
  const how = (date: string) => outlookOf(government, [inHouse("House", "2025 House election", date, "historical")]).held[0].how;
  assert.deepEqual([how("2025-05-01"), how("2026-05-31")], [APPOINTED, null]);
});

test("a head of government a parliament or a committee chooses is not said to be voted for by the people", () => {
  const next = (date: string, process: string) => factbookVotes({ "Executive branch": chamberEntry({ "expected date of next election": date, "election/appointment process": process }) }, "expected date of next election", true).map(({ name, how }) => [name, how]);
  assert.deepEqual(next("president: March 2028 chancellor: May 2029", "president directly elected by simple-majority popular vote; following the federal election, the party with the most members usually elects the chancellor, who is appointed by the president"), [["Presidential election", null], ["Vote for chancellor", "indirect"]]);
  assert.deepEqual(next("2029", "the monarchy is hereditary; following legislative elections, the Parliament usually elects the leader of the majority party as the prime minister"), [["Vote for head of government", "indirect"]]);
  assert.deepEqual(next("chief executive: 2029", "chief executive chosen by a 400-member Election Committee for a 5-year term"), [["Vote for chief executive", "indirect"]]);
});

test("a president chosen by a parliament is not said to have been voted for, also where the Factbook dates no vote", () => {
  const government = { "Executive branch": chamberEntry({ "election/appointment process": "president indirectly elected by the National Assembly from among its members for a single 5-year term" }) };
  assert.equal(outlookOf(government, [election("p", "2026 Ardenian presidential election", "2026-04-07", "historical")]).held[0].how, "indirect");
});

test("a day and a month of one vote are read together, and two dates of one vote are both told", () => {
  const { ahead } = electionLines([election("a", "2029 Ardenian presidential election", "2029-10-28", "source_dated_upcoming")], { place: "Ardenia", today: "2026-12-25", edition: EDITION, chambers: HOUSES, factbookExpected: [expectation("executive", "Presidential election", "2029-11"), expectation("lower", "House election", "2029-10")] });
  assert.deepEqual(nextElections(ahead).map(({ date, also }) => [date, also?.date ?? null]), [["2029-10-28", "2029-11"], ["2029-10", null]]);
});

test("the Factbook's dates are read as far as they go, and no further", () => {
  const read = (text: string) => partialDate(text)?.date ?? null;
  assert.deepEqual(
    ["28 October 2029, with a runoff, if needed, on 25 November 2029", "30-31 August 2021", "31 March and 21 April 2019", "24 April and 8 May 2024", "10/2023", "2028", "held in 4 rounds on 16, 23, and 30 May and 4 June 2022"].map(read),
    ["2029-10-28", "2021-08", "2019-04", "2024-05", "2023-10", "2028", "2022"],
  );
  assert.deepEqual(["scheduled for 24 December 2021 but not held", "postponed indefinitely", "44420", "TBD", "unknown"].map(read), [null, null, null, null, null]);
  assert.deepEqual(["scheduled for 2015 but has been postponed multiple times, currently to be held in December 2026", "March 2021 (postponed)", "were to be held by July 2024, but were delayed"].map(read), ["2026-12", null, null]);
  assert.deepEqual(partialDate("by January 2028"), { date: "2028-01", about: "by" });
  const german = { "Executive branch": { "expected date of next election": { text: "president: February 2027" }, "election/appointment process": { text: "president indirectly elected by a Federal Convention; the chancellor is appointed by the president" } } };
  assert.deepEqual(factbookVotes(german, "expected date of next election", true).map(({ name, date, how }) => [name, date, how]), [["Presidential election", "2027-02", "indirect"]]);
});

test("a chamber of appointed members has no election to come, whoever estimates one", () => {
  const government = { "Legislative branch": { "legislature name": { text: "House" }, "number of seats": { text: "151 (all appointed)" }, "expected date of next election": { text: "August 2028" } } };
  const { ahead } = electionLines([inHouse("House", "Next House election", "2028-09-02", "projection_due")], { place: "Ardenia", today: "2026-12-25", chambers: HOUSES.slice(0, 1), factbookChambers: chambersOf(government), factbookExpected: factbookVotes(government, "expected date of next election", true) });
  assert.deepEqual(ahead, []);
});

test("two counts of one chamber are both told, and equal ones are not a difference", () => {
  const printed = (seats: number) => chambersOf({ "Legislative branch": { "legislature name": { text: "House" }, "number of seats": { text: `${seats} (all directly elected)` } } });
  assert.deepEqual(sizeGaps(HOUSES.slice(0, 1), printed(99)), []);
  assert.deepEqual(sizeGaps(HOUSES.slice(0, 1), printed(98)).map(({ recorded, factbook }) => [recorded?.seats, factbook?.seats]), [[99, 98]]);
  // One name for one body in one source and a longer one in the other is no difference in seats.
  assert.deepEqual(sizeGaps(HOUSES.slice(0, 1).map((house) => ({ ...house, name: "House of Ardenia" })), printed(99)), []);
  assert.deepEqual(sizeGaps(HOUSES, printed(99)).map(({ recorded, factbook }) => [recorded?.name, factbook]), [["Senate", null]]);
});

test("a legislature is named in English, with the brackets that belong to its name", () => {
  const name = (text: string) => chambersOf({ "Legislative branch": { "legislature name": { text }, "number of seats": { text: "9" } } })[0].name;
  assert.deepEqual(["Parlement de Ardenia", "Cocos (Sample) Islands Shire Council", "Legislative Council or LegCo", "General Assembly (Asamblea General)"].map(name), ["Parliament", "Cocos (Sample) Islands Shire Council", "Legislative Council", "General Assembly"]);
});

test("a semicolon inside brackets ends nothing", () => {
  assert.equal(firstClause("25 December 1991 (from the Union; renamed Sample); notable earlier dates: 1157"), "25 December 1991 (from the Union; renamed Sample)");
  assert.equal(firstClause("9 May 1877 (proclaimed; 13 July 1878 (recognized)"), "9 May 1877 (proclaimed)");
});

const years = (from: number, values: readonly number[]) => values.map((value, i) => ({ year: from + i, value }));
const history = (sourceId: string, indicator: string, points: { year: number; value: number }[], nativeMax = 1) => ({ sourceId, indicator, nativeMin: 0, nativeMax, points, availability: [] });

test("the finding names the first measure with a clear change, and noise is not one", () => {
  const steps = (from: number, to: number) => years(2014, [from, ...Array(9).fill(from), to]);
  const vdem = (from: number, to: number) => history("vdem", "v2x_libdem", steps(from, to));
  const hdi = history("undp_hdi", "hdi", steps(0.8, 0.86));
  const bounds = { year: 2024, rows: [{ sourceId: "vdem", indicatorId: "v2x_libdem", value: 0.79, uncertaintyLower: 0.72, uncertaintyUpper: 0.82 }] };
  assert.equal(tenYearFinding(measureSeries([vdem(0.83, 0.79), hdi], bounds))?.title, "UNDP’s Human Development Index rose from 0.800 to 0.860 between 2014 and 2024");
  // The interval came with an edition whose figure is too far off to draw it around the line. It still says how sure the figure is.
  assert.match(tenYearFinding(measureSeries([vdem(0.85, 0.77), hdi], bounds))?.title ?? "", /^UNDP/);
  assert.equal(tenYearFinding(measureSeries([vdem(0.4, 0.79), hdi], bounds))?.title, "V-Dem’s Liberal Democracy Index rose from 0.400 to 0.790 between 2014 and 2024");
  assert.equal(tenYearFinding(measureSeries([vdem(0.5, 0.51), history("undp_hdi", "hdi", steps(0.8, 0.81))], null))?.title, "None of two measures moved clearly in ten years");
  assert.equal(tenYearFinding(measureSeries([history("undp_hdi", "hdi", years(2022, [0.4, 0.41]))], null)), null);
  assert.equal(latestValues(measureSeries([vdem(0.4, 0.6), history("undp_hdi", "hdi", years(2022, [0.4, 0.41]))], null)), "V-Dem 0.600 (2024) and UNDP 0.410 (2023)");
});

test("an interval is drawn only around the figure it was published for", () => {
  const read = (value: number) => {
    const [series] = measureSeries([history("vdem", "v2x_libdem", years(2024, [0.768]))], { year: 2024, rows: [{ sourceId: "vdem", indicatorId: "v2x_libdem", value, uncertaintyLower: value - 0.05, uncertaintyUpper: value + 0.05 }] });
    return [series.values[0].low !== undefined, series.intervalOfOtherEdition];
  };
  assert.deepEqual([read(0.768), read(0.769), read(0.5)], [[true, false], [true, true], [false, false]]);
});

test("the long view names its lowest and highest year only where they are apart", () => {
  const [long] = measureSeries([history("vdem", "v2x_libdem", years(1950, Array.from({ length: 60 }, (_, i) => (i === 10 ? 0.04 : i === 50 ? 0.85 : 0.5))))], null);
  assert.equal(longView(long)?.finding, "V-Dem’s index was lowest at 0.040 in 1960 and highest at 0.850 in 2000");
  const [short] = measureSeries([history("vdem", "v2x_libdem", years(2000, [0.1, 0.9]))], null);
  assert.equal(longView(short), null);
  const [flat] = measureSeries([history("vdem", "v2x_libdem", years(1900, Array.from({ length: 60 }, (_, i) => 0.03 + (i % 3) * 0.01)))], null);
  assert.equal(longView(flat)?.finding, "V-Dem’s index stayed between 0.030 and 0.050 from 1900 to 1959");
});

test("the opening sentence works without the country's name, and calls a territory what it is", () => {
  const say = (more: Partial<Parameters<typeof placeInWords>[0]> = {}) => placeInWords({ people: "3.4 million", continent: "Asia", capital: "Sample City", status: "UN member state", isState: true, ...more });
  assert.equal(say(), "Home to 3.4 million people in Asia. The capital is Sample City.");
  assert.equal(say({ people: null }), "A UN member state in Asia. The capital is Sample City.");
  assert.equal(say({ isState: false, status: "Dependency or territory" }), "A dependency or territory of 3.4 million people in Asia. The capital is Sample City.");
  assert.equal(say({ isState: false, status: "Associated state", people: null, continent: null, capital: null }), "An associated state.");
  const capital = (printed: string) => say({ people: "1", continent: null, capital: printed }).replace("Home to 1 people.", "").trim();
  assert.deepEqual(
    ["Sample (Sampel)", "Alpha (administrative capital); Beta (legislative capital)", "Alpha (political capital), Beta (commercial capital)", "Alpha; note - Beta is the seat of the legislature", "no official capital; offices in Alpha", "Alpha (aka Beta); Gamma is the administrative capital"].map(capital),
    ["The capital is Sample.", "The capitals are Alpha and Beta.", "The capitals are Alpha and Beta.", "The capital is Alpha.", "", "The capital is Alpha."],
  );
  assert.deepEqual([peopleInWords(1_410_000_000), peopleInWords(836_000), peopleInWords(496), peopleInWords(0), peopleInWords(null)], ["1.41 billion", "836,000", "496", null, null]);
});

test("what the Factbook counts of a chamber elected again since is said of the one before", () => {
  const chamber = (name: string, voted: string) => ({ "chamber name": { text: name }, "number of seats": { text: "100 (all directly elected)" }, "percentage of women in chamber": { text: "30%" }, "most recent election date": { text: voted } });
  const two = (lower: string, upper: string) => chambersOf({ "Legislative branch - lower chamber": chamber("House", lower), "Legislative branch - upper chamber": chamber("Senate", upper) });
  const held = (office: "lower" | "upper", date: string) => ({ office, date, name: `${office} election` }) as ElectionLine;
  // The source gives each of Japan's chambers the other's date: the later of the two stands for both.
  assert.deepEqual([...entryOvertaken(two("20 July 2025", "27 October 2024"), [held("lower", "2026-02-08"), held("upper", "2025-07-20")])], ["lower"]);
  assert.deepEqual([...entryOvertaken(two("22 October 2023", "22 October 2023"), [held("upper", "2025-10-26"), held("lower", "2025-10-26")])], ["lower", "upper"]);
  // A runoff weeks later is the same vote, and without a date nothing can be said.
  assert.equal(entryOvertaken(two("27 September 2025 to 11 October 2025", "27 September 2025 to 11 October 2025"), [held("lower", "2025-11-08")]).size, 0);
  assert.equal(entryOvertaken(two("", ""), [held("lower", "2025-11-08")]).size, 0);
  // The entry is dated by its edition. The last vote it knows of is no date of the entry.
  assert.equal(womenInWords(two("20 July 2020", "27 October 2023"), [held("lower", "2026-02-08")]), "Women hold 30% of seats in the Senate. In the Factbook’s entry, archived in January 2026 and older than the latest vote, women held 30% of seats in the House.");
});
