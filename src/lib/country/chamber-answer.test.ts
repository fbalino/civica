import "@/components/charts/ignore-css";
import assert from "node:assert/strict";
import test from "node:test";

import { chamberAnswer } from "./chamber-answer";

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

test("different leaders, or level ones, lead nothing", () => {
  const split = chamberAnswer([chamber("Senate", 10, { A: 6 }), chamber("House", 10, { B: 4, C: 3 })]);
  assert.deepEqual([split?.headline, split?.detail, split?.split], ["A different party leads each chamber", "Senate: A has a majority; House: B leads, two seats short of a majority.", true]);
  assert.deepEqual(split?.seats.map(({ party, held }) => [party, held]), [["A", 6], ["B", 4]]);
  assert.equal(chamberAnswer([chamber("Senate", 10, { A: 6 }), chamber("House", 10, { B: 4, C: 4 })])?.headline, "No party leads every chamber");
  const level = chamberAnswer([chamber("Assembly", 10, { A: 4, B: 4 })]);
  assert.deepEqual([level?.headline, level?.detail, level?.seats], ["No party leads", "The largest parties are level.", []]);
});

test("nothing is said when a chamber's parties cannot be shown", () => {
  assert.equal(chamberAnswer([]), null);
  assert.equal(chamberAnswer([chamber("Senate", 10, { A: 6 }), chamber("House", 10, {}, "Withheld.")]), null);
});
