import "../charts/ignore-css";

import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { ConstitutionArticle, ConstitutionDetail } from "@/lib/db/queries-constitution";
import { ConstitutionReader } from "./ConstitutionReader";

const section = (n: number, html: string, topics: string[] = []): ConstitutionArticle => ({ sectionId: `section/${n}`, headingLabel: "", topics, html: html as ConstitutionArticle["html"] });
const constitution: ConstitutionDetail = {
  jurisdictionId: "j",
  slug: "atlantis",
  name: "Atlantis",
  iso2: null,
  iso3: null,
  constituteProjectId: "Atlantis_1990",
  year: 1990,
  yearUpdated: 2010,
  lastFetched: "2026-07-01T00:00:00.000Z",
  articles: [
    section(1, "<h2>Title I. THE STATE</h2>"),
    section(2, "<h3>Chapter I</h3>"),
    section(3, "<h4>Article 1</h4>", ["freerel"]),
    section(4, "<p>All are free to believe.</p>"),
    section(5, "<h4>Article 2</h4>"),
    section(6, '<ol><li data-marker="a"><p>First.</p></li></ol>'),
  ],
};
const render = (overrides: Partial<ConstitutionDetail> = {}) => renderToStaticMarkup(createElement(ConstitutionReader, { constitution: { ...constitution, ...overrides }, sourceRetrievedAt: constitution.lastFetched }));

test("every entry of the contents leads to a section that is on the page", () => {
  const html = render();
  const nav = html.slice(html.indexOf("<nav"), html.indexOf("</nav>"));
  const targets = [...nav.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id);
  assert.ok(targets.length >= 5);
  for (const id of targets) assert.match(html, new RegExp(`<section id="${id}"`), id);
});

test("an untitled chapter is told apart by its articles and its topic", () => {
  const html = render();
  assert.match(html, /The State<\/span><span class="constitution-guide__extent">Title I, Articles 1 and 2/);
  assert.match(html, /Chapter I<span> Freedom of religion<\/span>/);
  assert.match(html, /topics the Constitute Project marks in it/);
});

test("a topic leads to its place and to the comparison with other countries", () => {
  const html = render();
  assert.match(html, /href="#sec-section-3" data-close="">Freedom of religion/);
  assert.match(html, /href="\/constitution\/atlantis\?topic=freerel"/);
});

test("the index of topics never claims to be complete", () => {
  assert.match(render(), /misses some that sit inside numbered clauses/);
});

test("the document's facts are the publisher's, and Civica's counts say so", () => {
  const html = render();
  assert.match(html, /Enacted<\/dt><dd>1990/);
  assert.match(html, /Last amendment in this text<\/dt><dd>2010/);
  assert.match(html, /<dt>Articles<\/dt><dd>2<\/dd>[\s\S]*Articles are counted by Civica from the headings\./);
  assert.match(html, /CC BY-NC 3\.0/);
  assert.match(render({ year: null, yearUpdated: null }), /Enacted<\/dt><dd>Unknown/);
});

test("the British collection is not shown as one text enacted in 1215", () => {
  const html = render({ constituteProjectId: "United_Kingdom_2013", year: 1215, yearUpdated: 2013 });
  assert.match(html, /Texts dated<\/dt><dd>1215 to 2013/);
  assert.doesNotMatch(html, /Enacted<\/dt>/);
});
