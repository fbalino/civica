import assert from "node:assert/strict";
import test from "node:test";

import { buildGovernanceChangeResult, type GovernanceChangeCountry } from "./explorer";
import { changeStory, middleMove } from "./story";

const country = (name: string, from: number, to: number): GovernanceChangeCountry => ({ name, slug: name.toLowerCase(), firstYear: 2000, values: [from, to] });
const world = (changes: readonly number[]) => changes.map((change, i) => country(`C${String(i).padStart(2, "0")}`, 50, 50 + change));
const result = (countries: readonly GovernanceChangeCountry[], isInverted = false) =>
  buildGovernanceChangeResult({ countries, startYear: 2000, endYear: 2001, isInverted });

const MANY = result(world([9, 7, ...Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 1 : -1)), -4]));

test("the finding names who moved most in each direction", () => {
  assert.equal(changeStory(MANY, "all", false)?.title, "C00 rose most; C32 fell furthest");
  assert.equal(changeStory(MANY, "increases", false)?.title, "C00 rose most");
  assert.equal(changeStory(MANY, "decreases", false)?.title, "C32 fell furthest");
});

test("the chart holds both ends and says how many are only in the table", () => {
  const story = changeStory(MANY, "all", false)!;
  assert.equal(story.items.length, 16);
  assert.equal(story.items[0].id, "c00");
  assert.equal(story.left, 33 - 16);
  assert.ok(changeStory(MANY, "decreases", false)!.items.every(({ from, to }) => to! < from!));
});

test("a tie for the largest move is not settled by the alphabet", () => {
  assert.match(changeStory(result(world([5, 5, ...Array.from({ length: 30 }, () => 0)])), "increases", false)!.title, /^C00 and C01 rose most$/);
  assert.match(changeStory(result(world(Array.from({ length: 32 }, () => 2))), "increases", false)!.title, /^C00 and 31 others rose most$/);
});

test("where an order is withheld there is no story to tell", () => {
  assert.equal(changeStory(result(world([9, -9])), "all", false), null);
});

test("a rise is a rise on the publisher's scale, whichever end is the favourable one", () => {
  const story = changeStory(result(world([9, ...Array.from({ length: 30 }, () => 0), -4]), true), "all", true)!;
  assert.equal(story.title, "C00 rose most; C31 fell furthest");
  assert.deepEqual(story.items[0].range, { low: 9, high: 9 });
});

test("half of the moves are no larger than the middle one, in either direction", () => {
  assert.equal(middleMove(result(world([4, -1, 2, 0])).rows), 1.5);
  assert.equal(middleMove(result(world([4, -1, 2])).rows), 2);
  assert.equal(middleMove([]), null);
});
