import assert from "node:assert/strict";
import test from "node:test";

import { clausesInOrder, withArticleHeadings } from "./stored-text";

test("the heading of an article becomes a heading, and prose stays prose", () => {
  assert.equal(withArticleHeadings("<p>Article 5</p>"), "<h4>Article 5</h4>");
  assert.equal(withArticleHeadings('<p>62. Power sharing</p>\n<ol><li>x</li></ol>'), "<h4>62. Power sharing</h4>\n<ol><li>x</li></ol>");
  assert.equal(withArticleHeadings('<p class="content">Article 5 applies.</p>'), '<p class="content">Article 5 applies.</p>');
  assert.equal(withArticleHeadings("<h3>Article 5</h3><p>Two</p>"), "<h3>Article 5</h3><p>Two</p>");
  const sentence = `<p>${"All laws in force at the union shall remain. ".repeat(6)}</p>`;
  assert.equal(withArticleHeadings(sentence), sentence);
});

test("a closing clause stored in front of the preamble goes back to its number", () => {
  const stray = { sectionId: "section/0", headingLabel: null, html: '<ol><li id="section/4">DONE in Convention</li></ol>' };
  const text = [1, 2, 3, 6, 7].map((number) => ({ sectionId: `section/${number}`, headingLabel: "Preamble", html: "<p>text</p>" }));
  assert.deepEqual(clausesInOrder([stray, ...text]).map((section) => (section as { sectionId: string }).sectionId), ["section/1", "section/2", "section/3", "section/0", "section/6", "section/7"]);
  // Without a number there is no saying where it belongs.
  const unnumbered = { ...stray, html: '<ol><li id="section/d3c9">Words replaced</li></ol>' };
  assert.deepEqual(clausesInOrder([unnumbered, ...text]), [unnumbered, ...text]);
  assert.deepEqual(clausesInOrder(text), text);
  assert.deepEqual(clausesInOrder([]), []);
});
