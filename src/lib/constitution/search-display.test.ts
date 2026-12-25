import assert from "node:assert/strict";
import test from "node:test";

import { displayPassage } from "./search-display";

/** "*word*" is a match. */
const segments = (marked: string) => marked.split("*").map((text, i) => ({ text, highlighted: i % 2 === 1 })).filter(({ text }) => text);
const show = (headingLabel: string | null, marked: string) => {
  const { title, within, excerpt } = displayPassage({ headingLabel, highlightSegments: segments(marked) });
  return [title, within, excerpt && excerpt.map(({ text, highlighted }) => (highlighted ? `*${text}*` : text)).join("")];
};

test("a heading is not repeated at the start of its text, and a cut is marked", () => {
  assert.deepEqual(show("19. Human dignity and personal freedoms", "Human *dignity* and personal freedoms The *dignity* of all persons shall be inviolable. In any judicial proceedings, during the enforcement"), [
    "19. Human dignity and personal freedoms", null, "The *dignity* of all persons shall be inviolable. In any judicial proceedings, during the enforcement …",
  ]);
  assert.deepEqual(show("Article 8. Respect for Human Dignity", "Article 8. Respect for Human *Dignity* The *dignity* of all persons shall be inviolable."), ["Article 8. Respect for Human Dignity", null, "The *dignity* of all persons shall be inviolable."]);
});

test("an article the words name is the title, with the chapter behind it", () => {
  assert.deepEqual(show("Chapter III. Principal Human Rights", "Article 46. Protection of Honor and *Dignity* Everyone has the right to protect his honor."), ["Article 46. Protection of Honor and Dignity", "Chapter III. Principal Human Rights", "Everyone has the right to protect his honor."]);
  assert.deepEqual(show("Chapter II", "Article 47 The national policy concerning *water* shall be based on"), ["Article 47", "Chapter II", "The national policy concerning *water* shall be based on …"]);
  assert.deepEqual(show("CHAPTER II. RIGHTS", "Article 51. (Right to *strike*) Workers shall have the right to *strike*."), ["Article 51. Right to strike", "CHAPTER II. RIGHTS", "Workers shall have the right to *strike*."]);
  assert.deepEqual(show("Title One", "Article 10. Human *Dignity* Human *dignity* is given to every human being."), ["Article 10. Human Dignity", "Title One", "Human *dignity* is given to every human being."]);
});

test("a heading that is not clearly one stays in the text", () => {
  assert.deepEqual(show("Chapter II", "Article 5. Citizens of The Gambia have the *right*."), ["Article 5", "Chapter II", "Citizens of The Gambia have the *right*."]);
  assert.deepEqual(show("Chapter II", "Article 9. Parliament shall by law regulate Any *strike*."), ["Article 9", "Chapter II", "Parliament shall by law regulate Any *strike*."]);
});

test("a match in a heading alone has no text to quote, and the middle of a sentence says so", () => {
  assert.deepEqual(show("10. Human dignity", "Human *dignity*"), ["10. Human dignity", null, null]);
  assert.deepEqual(show("Chapter II", "access to potable *water* is a right."), ["Chapter II", null, "… access to potable *water* is a right."]);
  assert.deepEqual(show(null, "*Water* is a resource."), ["Constitutional provision", null, "*Water* is a resource."]);
});
