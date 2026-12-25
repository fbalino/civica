import "@/components/charts/ignore-css";
import assert from "node:assert/strict";
import test from "node:test";

import { chamberAnswer, oneChamberAnswer } from "./chamber-answer";
import { chambersOfLegislature } from "./chambers";

const chamber = (name: string, total: number, seats: Record<string, number>, withheld?: string) => ({
  id: name.toLowerCase(),
  name,
  total,
  withheld,
  parties: Object.entries(seats).map(([party, held]) => ({ id: party, name: party, seats: held })),
});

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

const body = (name: string, total: number, parties: Record<string, number>) => ({ id: name, slot: "lower" as const, name, total, parties: Object.entries(parties).map(([party, seats]) => ({ id: `${name} ${party}`, name: party, seats, color: "var(--party-1)" })), withheldReason: null, governingPartyIds: [], source: null });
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

test("one readable chamber of two is answered by name, and the other is said to be missing", () => {
  const spain = [chamber("Congress", 350, { "People's Party": 137, Other: 121 }), chamber("Senate", 265, {}, "Withheld.")];
  assert.equal(chamberAnswer(spain), null);
  assert.deepEqual(oneChamberAnswer(spain), { headline: "People's Party leads in the Congress", detail: "39 seats short of a majority. The parties of the Senate are not shown.", of: "congress" });
  assert.equal(oneChamberAnswer([chamber("Assembly", 10, {}, "Withheld.")]), null);
  assert.equal(oneChamberAnswer([chamber("Senate", 10, { A: 6 }), chamber("House", 10, { A: 6 })]), null);
});
