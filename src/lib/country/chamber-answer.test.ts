import "@/components/charts/ignore-css";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";

import { readChamber } from "@/components/charts/power/chamber";
import { factbookChamberLines } from "@/lib/legislatures/factbook-chambers";

import { chamberFinding, seatChambers } from "@/lib/compare/chambers";
import { NO_PUBLISHER } from "@/lib/legislatures/composition";
import { chamberAnswer, whoControls } from "./chamber-answer";
import type { LegislatureChamber } from "@/lib/legislatures/chamber-view";
import { chambersOfLegislature, forEitherChamber, NO_PARTY_SEATS } from "./chambers";

/** The Factbook's Government section of every place, public domain. */
const PLACES: Record<string, { government: Record<string, unknown> | null }> = JSON.parse(gunzipSync(readFileSync(new URL("./__fixtures__/places-2026-12-25.json.gz", import.meta.url))).toString("utf8"));

/** The seats the names leave over, as a source prints them: "Others". */
const rest = (total: number, seats: Record<string, number>) => total - Object.values(seats).reduce((sum, held) => sum + held, 0);

/** Every seat has a party on record, or stands among the others. */
const chamber = (name: string, total: number, seats: Record<string, number>, withheld?: string) => ({
  id: name.toLowerCase(),
  name,
  total,
  withheld,
  parties: [...Object.entries(seats).map(([party, held]) => ({ id: party, name: party, seats: held })), ...(withheld ? [] : [{ id: "others", name: "Others", seats: rest(total, seats), remainder: true }])],
});
/** Some seats have no party on record. */
const partly = (name: string, total: number, seats: Record<string, number>) => ({ ...chamber(name, total, seats), parties: chamber(name, total, seats).parties.filter(({ id }) => id !== "others") });

test("says how far the leading party is from a majority in each chamber", () => {
  const answer = chamberAnswer([chamber("Senate", 31, { "Broad Front": 16, National: 9 }), chamber("House", 99, { "Broad Front": 48, National: 29 })]);
  assert.equal(answer?.headline, "Broad Front leads");
  assert.equal(answer?.detail, "A majority in the Senate; two seats short of a majority in the House.");
  assert.deepEqual(answer?.seats.map(({ held, total }) => [held, total]), [[16, 31], [48, 99]]);
});

test("a majority everywhere is said once", () => {
  assert.deepEqual(
    [chamberAnswer([chamber("Senate", 10, { A: 6 }), chamber("House", 20, { A: 15 })]), chamberAnswer([chamber("Assembly", 10, { A: 6 })])].map((answer) => [answer?.headline, answer?.detail]),
    [["A has a majority", "A majority in both chambers."], ["A has a majority", "A majority."]],
  );
});

test("one seat is one seat, and half the seats is no majority", () => {
  assert.equal(chamberAnswer([chamber("Assembly", 100, { A: 50, B: 49 })])?.detail, "One seat short of a majority.");
});

test("two names at the top are never called two parties: the headline keeps to who has a majority", () => {
  const split = chamberAnswer([chamber("Senate", 10, { A: 6 }), chamber("House", 10, { B: 4, C: 3 })]);
  assert.deepEqual([split?.headline, split?.detail, split?.split], ["A has a majority in the Senate", "Senate: A has a majority; House: B leads, two seats short of a majority.", true]);
  assert.deepEqual(split?.seats.map(({ party, held }) => [party, held]), [["A", 6], ["B", 4]]);
  assert.equal(chamberAnswer([chamber("Senate", 10, { A: 6 }), chamber("The House", 10, { B: 7 })])?.headline, "A has a majority in the Senate and B in the House");
  assert.equal(chamberAnswer([chamber("Senate", 10, { A: 5, B: 4 }), chamber("House", 10, { B: 4, C: 4 })])?.headline, "No party has a majority in either chamber");
  const level = chamberAnswer([chamber("Assembly", 10, { A: 4, B: 4 })]);
  assert.deepEqual([level?.headline, level?.detail, level?.seats], ["No party leads", "The largest parties are level.", []]);
});

const body = (name: string, total: number, parties: Record<string, number>): LegislatureChamber => ({ id: name, slot: "lower" as const, name, total, parties: Object.entries({ ...parties, Others: rest(total, parties) }).map(([party, seats]) => ({ id: `${name} ${party}`, name: party, seats, color: "var(--party-1)" })), withheldReason: null, governingPartyIds: [], source: IPU });
const IPU = { id: "ipu_parline", url: null, retrievedAt: null };
/** The same chamber where only the result of its last vote is on record. */
const wonIn = (votedOn: string, covers: "whole" | "part" | "after", total: number, { name, parties }: LegislatureChamber, newer: { date: string; held: boolean } | null = null): LegislatureChamber => ({ ...body(name, total, {}), parties: [], source: null, last: { votedOn, covers, newer, seats: parties.reduce((sum, { seats }) => sum + seats, 0), parties, source: IPU } });
const upper = (chamber: LegislatureChamber): LegislatureChamber => ({ ...chamber, slot: "upper" });
const legislature = (lower: ReturnType<typeof body>, upper: ReturnType<typeof body>) => chamberAnswer(chambersOfLegislature({ lower, upper: { ...upper, slot: "upper" } }));

test("India: one party written in full and in initials leads both houses", () => {
  const answer = legislature(body("Lok Sabha", 543, { "Bharatiya Janata Party": 240, "Indian National Congress": 99 }), body("Rajya Sabha", 245, { BJP: 102, INC: 29 }));
  assert.deepEqual([answer?.headline, answer?.split], ["Bharatiya Janata Party leads", false]);
});

test("Germany: the states a party leads are not a second party, and no majority is claimed", () => {
  const answer = legislature(body("German Bundestag", 630, { "Christian Democratic Union (CDU)": 164, "Alternative for Germany (AfD)": 152 }), body("Federal Council", 69, { "CDU/CSU-led states": 32, "SPD-led states": 18 }));
  assert.equal(answer?.headline, "No party has a majority in either chamber");
  assert.match(answer?.detail ?? "", /CDU\/CSU-led states lead, three seats short/);
});

test("the United Kingdom: Labour is one party in both houses, and leads only one", () => {
  const answer = legislature(body("House of Commons", 650, { "Labour Party": 403, "Conservative Party": 116 }), body("House of Lords", 800, { Conservative: 280, Labour: 210 }));
  assert.equal(answer?.headline, "Labour Party has a majority in the House of Commons");
});

test("nothing is said when a chamber's parties cannot be shown", () => {
  assert.equal(chamberAnswer([]), null);
  assert.equal(chamberAnswer([chamber("Senate", 10, { A: 6 }), chamber("House", 10, {}, "Withheld.")]), null);
});

test("a coalition written out as a list is named by its first party", () => {
  const italy = "Coalition Brothers of Italy (FdI) - Lega - Forza Italia - Us Moderates (Noi moderati, NM)";
  assert.equal(chamberAnswer([chamber("Senate", 10, { [italy]: 6 }), chamber("House", 10, { [italy]: 6 })])?.headline, "Brothers of Italy and its allies have a majority");
  const burundi = "National Council for the Defense of Democracy - Front for the Defense of Democracy";
  assert.equal(chamberAnswer([chamber("Assembly", 10, { [burundi]: 6 })])?.headline, `${burundi} has a majority`);
});

test("one readable chamber of two is answered by name, and the page says why the other is not", () => {
  const spain = [chamber("Congress", 350, { "People's Party": 137 }), chamber("Senate", 265, {}, "The rows are a list of members.")];
  const { answer, why } = whoControls(spain);
  assert.deepEqual([answer?.headline, answer?.detail, why], ["People's Party leads in the Congress", "39 seats short of a majority.", "Senate: the rows are a list of members."]);
});

test("nobody is short of a majority while the seats without a party could make one", () => {
  const { answer } = whoControls([partly("House of Representatives", 80, { "Democratic Rally": 17, "Progressive Party": 15, "Democratic Party": 9, "Sample Front": 8, "Other List": 7 })]);
  assert.equal(answer?.headline, "Democratic Rally holds the most seats on record");
  assert.equal(answer?.detail, "17 of 80 seats, with no party on record for 24.");
  assert.equal(answer?.seats[0].open, true);
  const both = whoControls([partly("Chamber of Deputies", 257, { A: 95, B: 90 }), partly("Senate", 72, { C: 26, A: 20 })]).answer;
  assert.equal(both?.headline, "No majority is on record in either chamber");
  assert.doesNotMatch(both?.detail ?? "", /short|needed/);
  // Seats without a party that change nothing take nothing away.
  assert.equal(whoControls([partly("Assembly", 100, { A: 40, B: 55 }), partly("Senate", 10, { B: 6, A: 1 })]).answer?.headline, "B has a majority");
});

test("Cyprus: vacant seats are no gap in the record, and the majority says on how many seats it is measured", () => {
  const { vacant } = factbookChamberLines(PLACES.cyprus.government, "lower", "House of Representatives");
  assert.deepEqual(vacant, { seats: null, words: "all seats of Turkish Cypriot members have remained vacant since 1964", majority: null });
  // The seats are the Factbook's own list, of the election before.
  const house = { ...partly("House of Representatives", 80, { "Democratic Rally": 17, "Progressive Party": 15, "Democratic Party": 9, "National Popular Front": 4, "Movement of Social Democrats": 4, "Democratic Alignment": 4, "Green Party": 3 }), vacant: vacant! };
  const { answer, remarks } = whoControls([house]);
  assert.deepEqual([answer?.headline, answer?.detail], ["Democratic Rally leads", "24 seats short of a majority."]);
  assert.equal(remarks, "A majority is 41 of all 80 seats, the 24 vacant ones included. The CIA World Factbook: \u201call seats of Turkish Cypriot members have remained vacant since 1964\u201d.");
  assert.deepEqual(readChamber(house).blocs.at(-1), { id: "vacant", name: "Vacant", seats: 24, kind: "vacant" });
  assert.doesNotMatch(`${answer?.detail} ${remarks}`, /no party on record/i);
});

test("Ukraine: the source counts the vacant seats and gives the majority of all of them", () => {
  const { vacant } = factbookChamberLines(PLACES.ukraine.government, "lower", "Parliament");
  assert.deepEqual([vacant?.seats, vacant?.majority], [26, 226]);
  const reading = readChamber({ ...partly("Parliament", 450, { "Servant of the People": 254, Others: 160 }), vacant: vacant! });
  // Ten more seats have no party on record, and nobody calls them vacant.
  assert.deepEqual(reading.blocs.slice(-2).map(({ kind, seats }) => [kind, seats]), [["unattributed", 10], ["vacant", 26]]);
});

test("no other place in the Factbook is given vacant seats", () => {
  const found = Object.entries(PLACES).flatMap(([slug, { government }]) => (["lower", "upper"] as const).flatMap((slot) => (factbookChamberLines(government, slot, "").vacant ? [`${slug} ${slot}`] : [])));
  assert.deepEqual(found, ["cyprus lower", "ukraine lower"]);
});

test("the chambers the Factbook says are renewed in parts are read as such", () => {
  const part = Object.entries(PLACES).flatMap(([slug, { government }]) => (["lower", "upper"] as const).flatMap((slot) => (factbookChamberLines(government, slot, "").renewal === "part" ? [`${slug} ${slot}`] : [])));
  for (const chamber of ["japan upper", "argentina lower", "argentina upper", "australia upper", "chile upper", "brazil upper", "liberia upper", "haiti upper"]) assert.ok(part.includes(chamber), chamber);
  assert.ok(!part.includes("japan lower"));
});

test("a party that won seats in one partial vote is never said to hold or lead the chamber", () => {
  const senate = wonIn("2025-10-26", "part", 70, body("Senate", 22, { "Party A": 12, "Party B": 8 }));
  const deputies = wonIn("2025-10-26", "part", 250, body("Chamber of Deputies", 120, { "Party A": 61, "Party B": 50 }));
  const { answer } = whoControls(chambersOfLegislature({ lower: deputies, upper: upper(senate) }));
  assert.equal(answer?.headline, "Party A won the most seats voted on in both chambers in October 2025");
  assert.equal(answer?.detail, "Chamber of Deputies: 61 of 120, in a chamber of 250; Senate: 12 of 22, in a chamber of 70. Who holds the other seats is not on record.");
  assert.ok(answer?.seats.every(({ open }) => open), "nobody is measured against a majority");
  const compared = [...seatChambers([deputies, senate]).values()].map(chamberFinding);
  assert.doesNotMatch([answer?.headline, answer?.detail, ...compared].join(" "), /(?<!Who )\b(?:hold|holds|lead|leads|short|majority)\b/);
});

test("beside a chamber elected whole, the result of a partial vote is told with its own date", () => {
  const { answer, why, won } = whoControls(chambersOfLegislature({ lower: body("House of Representatives", 465, { "Party A": 316 }), upper: upper(wonIn("2025-07-20", "part", 248, body("House of Councillors", 125, { "Party A": 39, "Party B": 22 }))) }));
  assert.equal(answer?.headline, "Party A has a majority in the House of Representatives");
  assert.equal(why, "House of Councillors: Party A won the most seats voted on in July 2025: 39 of 125, in a chamber of 248. Who holds the other seats is not on record.");
  assert.deepEqual(won, [why]);
});

test("a past result answers in the past tense, with its date and with what is not on record since", () => {
  const only = (chamber: LegislatureChamber) => whoControls(chambersOfLegislature({ lower: chamber, upper: null })).answer;
  const past = only(wonIn("2022-10-02", "whole", 513, body("Chamber of Deputies", 513, { "Party A": 99, "Party B": 69 })));
  assert.deepEqual([past?.headline, past?.detail, past?.past], ["Party A won the most seats in October 2022", "99 of 513 seats. Civica holds no newer count.", true]);
  assert.match(only(wonIn("2021-06-21", "whole", 550, body("House", 460, { "Party A": 440 }), { date: "2026-06-01", held: true }))?.detail ?? "", /^440 of the 460 seats in the result, in a chamber of 550\. The vote of June 2026 has no result on record\.$/);
  // The Senate was not voted on whole, so its majority is what the party had, and not what it won.
  const congress = whoControls(chambersOfLegislature({ lower: wonIn("2024-11-05", "whole", 435, body("House", 435, { "Party A": 220 }), { date: "2026-11", held: false }), upper: upper(wonIn("2024-11-05", "after", 100, body("Senate", 100, { "Party A": 53 }), { date: "2026-11-03", held: false })) })).answer;
  assert.equal(congress?.headline, "Party A had a majority in both chambers after the vote of November 2024");
  assert.match(congress?.detail ?? "", /The vote due in November 2026 has no result on record\.$/);
});

test("where independents are as many as the largest party, nobody is simply first", () => {
  const { remarks } = whoControls([{ id: "a", name: "Assembly", total: 71, parties: [{ id: "p", name: "Party A", seats: 14 }, { id: "i", name: "Independents", seats: 20, remainder: true }, { id: "o", name: "Others", seats: 37, remainder: true }] }]);
  assert.equal(remarks, "Independents hold 20 seats.");
});

test("China: seats by party that nobody signs are shown nowhere, with one sentence on the country page, the data tab, and compare", () => {
  const congress: LegislatureChamber = { ...body("National People's Congress", 2980, {}), parties: [], source: null, withheldReason: NO_PUBLISHER };
  const { answer, shown, why } = whoControls(chambersOfLegislature({ lower: congress, upper: null }));
  assert.deepEqual([answer, shown, why], [null, [], NO_PUBLISHER]);
  const compared = seatChambers([congress]).get(congress.id)!;
  assert.equal(chamberFinding(compared), "2,980 seats");
  assert.equal(readChamber(compared).problem, NO_PUBLISHER);
  const beside = whoControls(chambersOfLegislature({ lower: congress, upper: upper(body("Council", 10, { A: 6 })) }));
  assert.deepEqual([beside.answer?.headline, beside.why], ["A has a majority in the Council", "National People's Congress: the record names no publisher for this chamber’s seats by party, so Civica does not show them."]);
});

test("a reason that holds for both chambers speaks of both, and never of this one", () => {
  const unsigned = (name: string): LegislatureChamber => ({ ...body(name, 90, {}), parties: [], source: null, withheldReason: NO_PUBLISHER });
  const { why } = whoControls(chambersOfLegislature({ lower: unsigned("National Assembly"), upper: upper(unsigned("National Council of Provinces")) }));
  assert.equal(why, "The record names no publisher for the seats by party in either chamber, so Civica does not show them.");
  const noParties = readChamber({ id: "a", name: "Assembly", total: 9, parties: [] }).problem!;
  for (const reason of [NO_PUBLISHER, NO_PARTY_SEATS, noParties]) assert.match(forEitherChamber(reason), /either chamber/);
  // One chamber alone keeps its words, and so does a reason of its own beside another.
  assert.equal(whoControls(chambersOfLegislature({ lower: unsigned("National Assembly"), upper: null })).why, NO_PUBLISHER);
});

test("Saudi Arabia: nobody wins a council whose members are appointed", () => {
  assert.equal(factbookChamberLines(PLACES["saudi-arabia"].government, "lower", "Shura Council").appointed, true);
  const council: LegislatureChamber = { ...body("Shura Council", 151, {}), parties: [], source: null, withheldReason: NO_PUBLISHER, appointed: true };
  assert.equal(chambersOfLegislature({ lower: council, upper: null })[0].noMajority, true);
  assert.equal(chamberFinding(seatChambers([council]).get(council.id)!), "151 seats, all appointed");
  // Appointees whose parties are on record are read like any others.
  assert.equal(chambersOfLegislature({ lower: { ...body("House of Peoples", 15, { A: 4 }), appointed: true }, upper: null })[0].noMajority, undefined);
});

test("a verb follows its party in number, on compare as elsewhere", () => {
  const allied = body("Chamber", 10, { "Sample Party (SP) and its allies": 6 });
  assert.equal(chamberFinding(seatChambers([allied]).get("Chamber")!), "Sample Party (SP) and its allies have a majority");
});

test("one party ahead in two chambers by two votes leaves the meters the chambers' names, and two parties their own", () => {
  const lower = wonIn("2022-10-02", "whole", 513, body("Chamber of Deputies", 513, { "Party A": 99, "Party B": 69 }));
  const senate = (seats: Record<string, number>) => whoControls(chambersOfLegislature({ lower, upper: upper(wonIn("2022-10-02", "part", 81, body("Senate", 27, seats))) })).answer;
  const [same, other] = [senate({ "Party A": 8, "Party B": 4 }), senate({ "Party B": 8, "Party A": 4 })];
  assert.deepEqual([same?.split, same?.seats.map(({ name }) => name)], [false, ["Chamber of Deputies", "Senate, seats voted on"]]);
  assert.equal(other?.split, true);
});
