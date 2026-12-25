import "@/components/charts/ignore-css";
import assert from "node:assert/strict";
import test from "node:test";

import { chamberFinding, seatChambers } from "@/lib/compare/chambers";
import { chamberAnswer, NO_PUBLISHER, whoControls } from "./chamber-answer";
import { chambersOfLegislature } from "./chambers";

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

const body = (name: string, total: number, parties: Record<string, number>, signed = true) => ({ id: name, slot: "lower" as const, name, total, parties: Object.entries({ ...parties, Others: rest(total, parties) }).map(([party, seats]) => ({ id: `${name} ${party}`, name: party, seats, color: "var(--party-1)" })), withheldReason: null, governingPartyIds: [], source: signed ? { id: "ipu_parline", url: null, retrievedAt: null } : null });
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

test("Cyprus: nobody is short of a majority while the seats without a party could make one", () => {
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

test("China: seats by party that nobody signs are drawn and claim nothing, on the country page, the data tab, and compare", () => {
  const congress = body("National People's Congress", 2980, { "Chinese Communist Party": 2090, "Jiusan Society": 63 }, false);
  assert.deepEqual(whoControls(chambersOfLegislature({ lower: congress, upper: null })), { answer: null, shown: [], why: NO_PUBLISHER });
  assert.doesNotMatch(chamberFinding(seatChambers([congress]).get(congress.id)!), /majority|leads/);
  const signed = whoControls(chambersOfLegislature({ lower: congress, upper: { ...body("Council", 10, { A: 6 }), slot: "upper" } }));
  assert.deepEqual([signed.answer?.headline, signed.why], ["A has a majority in the Council", "National People's Congress: the record names no publisher for its seats by party."]);
});

test("Saudi Arabia: nobody wins a council whose members are appointed", () => {
  const council = { ...body("Shura Council", 151, {}), parties: [{ id: "a", name: "Appointed Members", seats: 150, color: "var(--party-1)" }] };
  assert.equal(chambersOfLegislature({ lower: council, upper: null })[0].noMajority, true);
  assert.equal(seatChambers([council]).get(council.id)?.noMajority, true);
  assert.equal(whoControls(chambersOfLegislature({ lower: council, upper: null })).answer?.headline, "No party on record");
});

test("a verb follows its party in number, on compare as elsewhere", () => {
  const allied = body("Chamber", 10, { "Sample Party (SP) and its allies": 6 });
  assert.equal(chamberFinding(seatChambers([allied]).get("Chamber")!), "Sample Party (SP) and its allies have a majority");
});
