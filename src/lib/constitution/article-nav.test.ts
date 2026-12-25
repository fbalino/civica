import assert from "node:assert/strict";
import test from "node:test";

import type { ConstitutionArticle } from "@/lib/db/queries-constitution";
import { buildConstitutionOutline, outlineIds, readHeading, topicPlaces, type OutlineEntry } from "./article-nav";

let next = 0;
const section = (html: string, topics: string[] = []): ConstitutionArticle => ({ sectionId: `section/${(next += 1)}`, headingLabel: "", topics, html: html as ConstitutionArticle["html"] });
const outline = (...articles: ConstitutionArticle[]) => {
  next = 0;
  return buildConstitutionOutline(articles);
};
const said = ({ number, title, span, topics }: OutlineEntry) => [number, title, span, topics.join("+") || null].filter(Boolean).join(" | ");

test("a heading is read as its number and its title", () => {
  const read = (text: string) => {
    const { number, title } = readHeading(text);
    return [number, title];
  };
  assert.deepEqual(read("Chapter III. Rights and Duties"), ["Chapter III", "Rights and Duties"]);
  assert.deepEqual(read("SECTION I The Nation and Its Sovereignty"), ["Section I", "The Nation and Its Sovereignty"]);
  assert.deepEqual(read("Title II. THE PRESIDENT OF THE REPUBLIC"), ["Title II", "The President of the Republic"]);
  assert.deepEqual(read("THE SUCCESSION TO THE THRONE ACT. (Amended in 2009)"), [null, "The Succession to the Throne Act. (Amended in 2009)"]);
  assert.deepEqual(read("CHAPTER ONE. GENERAL PROVISIONS"), ["Chapter One", "General Provisions"]);
  assert.deepEqual(read("Article 6. [Marriage - Family - Children]"), ["Article 6", "Marriage - Family - Children"]);
  assert.deepEqual(read("12. Freedom and security of the person"), ["12", "Freedom and security of the person"]);
  assert.deepEqual(read("IV. LEGISLATIVE POWER"), ["IV", "Legislative Power"]);
  assert.deepEqual(read("Part IVA. FUNDAMENTAL DUTIES"), ["Part IVA", "Fundamental Duties"]);
  assert.deepEqual(read("Chapter III"), ["Chapter III", null]);
  assert.deepEqual(read("VII"), ["VII", null]);
  assert.deepEqual(read("II-VIII"), ["II-VIII", null]);
  assert.deepEqual(read("Preamble"), [null, "Preamble"]);
});

test("chapters without titles stand under their part, with the articles they cover and what Constitute says they are about", () => {
  const { entries, sections, articleCount } = outline(
    section("<h2>SECTION I The Nation</h2>"),
    section("<h3>Chapter I</h3>"),
    section("<h4>Article 1</h4>"),
    section("<p>The Republic is an association.</p>"),
    section("<h4>Article 2</h4>"),
    section("<h4>Article 3</h4>"),
    section("<h3>Chapter II</h3>"),
    section("<h4>Article 4</h4>", ["freerel"]),
  );
  assert.deepEqual(entries.map(said), ["Section I | The Nation | Articles 1 to 4"]);
  assert.deepEqual(entries[0].entries.map(said), ["Chapter I | Articles 1 to 3", "Chapter II | Article 4 | freerel"]);
  assert.deepEqual(entries[0].entries[0].articles.map(({ id, number }) => [id, number]), [["sec-section-3", "1"], ["sec-section-5", "2"], ["sec-section-6", "3"]]);
  assert.deepEqual(sections.map(({ kind }) => kind), ["part", "heading", "number", "text", "number", "number", "heading", "number"]);
  assert.equal(articleCount, 4);
});

test("a long chapter without a title is named by the branch of the taxonomy most of its topics are in", () => {
  const { entries } = outline(
    section("<h2>Part IV</h2>"),
    section("<h3>Article 30</h3>", ["lhterm", "lhselect"]),
    section("<h3>Article 31</h3>", ["housenum", "amend"]),
    section("<h3>Article 32</h3>", ["lhage"]),
  );
  assert.deepEqual(entries.map(said), ["Part IV | Articles 30 to 32 | legislature"]);
});

test("a title is never invented: without one, without articles and without topics the number stands alone", () => {
  assert.deepEqual(outline(section("<h2>Part VII</h2>"), section("<p>Text.</p>")).entries.map(said), ["Part VII"]);
});

test("section numbers printed only as list markers are counted", () => {
  const { entries } = outline(
    section('<h2>Part IV</h2>\n<ol><li data-marker="28">\n<p>The assembly.</p>\n</li></ol>'),
    section("<h3>29</h3>"),
    section('<ol><li data-marker="1">\n<p>Any subject.</p>\n</li></ol>'),
    section("<h3>30</h3>"),
  );
  assert.deepEqual(entries.map(said), ["Part IV | 28 to 30"]);
});

test("what follows a preamble stands beside it", () => {
  const { entries, sections } = outline(section("<h2>Preamble</h2>"), section("<h3>Article I</h3>"), section("<h4>Section 1</h4>"), section("<h4>Section 2</h4>"), section("<h3>Article II</h3>"));
  assert.deepEqual(entries.map(said), ["Preamble", "Article I | Sections 1 and 2", "Article II"]);
  // Over numbered sections it is a heading; two numbers cannot hang beside one text.
  assert.deepEqual(sections.map(({ kind }) => kind), ["part", "heading", "number", "number", "number"]);
});

test("numbering that starts again inside a part gives it no first and last article", () => {
  const { entries } = outline(
    section("<h2>The Instrument of Government</h2>"),
    section("<h3>Chapter 1. Basic principles</h3>"),
    section("<h4>Art 1</h4>"),
    section("<h4>Art 2</h4>"),
    section("<h3>Chapter 2. Rights</h3>"),
    section("<h4>Art 1</h4>"),
  );
  assert.deepEqual(entries.map(said), ["The Instrument of Government"]);
  assert.deepEqual(entries[0].entries.map(said), ["Chapter 1 | Basic principles | Articles 1 and 2", "Chapter 2 | Rights | Article 1"]);
});

test("every heading and every topic leads to a section that is on the page", () => {
  const { entries, sections } = outline(section("<h2>Title I</h2>", ["amend"]), section("<h3>Chapter I. The &amp; Union</h3>"), section("<p>Text.</p>", ["amend", "amend", "relig"]));
  const ids = new Set(sections.map(({ domId }) => domId));
  assert.equal(entries[0].entries[0].title, "The & Union");
  assert.ok(outlineIds(entries).every((id) => ids.has(id)));
  assert.deepEqual([...topicPlaces(sections)], [["amend", ["sec-section-1", "sec-section-3"]], ["relig", ["sec-section-3"]]]);
});

test("the count is called articles only where the text calls everything it numbers an article", () => {
  assert.equal(outline(section("<h2>Chapter I. The State</h2>"), section("<h3>Article 1</h3>"), section("<h3>Article 2</h3>")).onlyArticles, true);
  // The United States: seven articles of numbered sections, then amendments.
  assert.equal(outline(section("<h2>Article I</h2>"), section("<h3>Section 1</h3>"), section("<h2>Amendments</h2>"), section("<h3>Amendment I</h3>")).onlyArticles, false);
});
