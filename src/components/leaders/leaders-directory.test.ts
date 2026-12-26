import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { WorldLeadersDirectoryClient, type LeaderListEntry } from "./WorldLeadersDirectoryClient";

const entry = (more: Partial<LeaderListEntry>): LeaderListEntry => ({
  key: "t1",
  personId: "p1",
  personName: "Ada Example",
  jurisdictionName: "Aland",
  jurisdictionSlug: "aland",
  continent: "Europe",
  sourceId: "wikidata",
  sourceUrl: "https://www.wikidata.org/wiki/Q1",
  sourceRetrievedAt: "2026-12-08T02:00:27.243Z",
  offices: [{ type: "head_of_state", name: "President of Aland", startDate: "2020-01-02" }],
  since: "2020-01-02",
  ...more,
});
const words = (entries: LeaderListEntry[]) =>
  renderToStaticMarkup(createElement(WorldLeadersDirectoryClient, { entries })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("the leader's own name stands under the English one, with its language", () => {
  assert.match(words([entry({ personNameForms: [{ languageTag: "ru", languageLabel: "Russian", value: "Ада" }] })]), /Ada Example Ада Russian Aland/);
});

test("both offices stand on one line, and a start that differs or is missing is said", () => {
  const [state] = entry({}).offices;
  const text = words([entry({ offices: [state, { ...state, type: "head_of_government", startDate: "2021-03-04" }] })]);
  assert.match(text, /President of Aland Head of state and of government January 2, 2020 Head of government since March 4, 2021/);
  assert.match(words([entry({ offices: [state, { ...state, type: "head_of_government", startDate: undefined }] })]), /Start as head of government not on record/);
});

test("an unknown start is an absence, and an interim title or a shared office is marked", () => {
  const [state] = entry({}).offices;
  const text = words([entry({ since: undefined, coLeadership: true, offices: [{ ...state, startDate: undefined, capacity: "interim" }] })]);
  assert.match(text, /co-leadership/);
  assert.match(text, /President of Aland interim/);
  assert.match(text, /Not on record/);
});

test("the day of reading stands in a row only where the rows differ", () => {
  assert.doesNotMatch(words([entry({})]), /read Dec/);
  assert.match(words([entry({}), entry({ key: "t2", sourceRetrievedAt: "2026-11-01T00:00:00.000Z" })]), /Wikidata .*?read December 8, 2026.*read November 1, 2026/);
});

test("the region filter uses the five canonical regions instead of raw continent names", () => {
  const html = renderToStaticMarkup(createElement(WorldLeadersDirectoryClient, {
    entries: [
      entry({ key: "t1", continent: "South America" }),
      entry({ key: "t2", continent: "North America" }),
      entry({ key: "t3", continent: "Central America" }),
    ],
  }));
  assert.match(html, /<option[^>]*value="Americas"[^>]*>Americas<\/option>/);
  assert.doesNotMatch(html, /<option[^>]*value="South America"/);
  assert.doesNotMatch(html, /<option[^>]*value="North America"/);
  assert.doesNotMatch(html, /<option[^>]*value="Central America"/);
});
