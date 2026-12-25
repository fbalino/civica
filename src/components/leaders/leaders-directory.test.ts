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
  iso2: null,
  continent: "Europe",
  sourceId: "wikidata",
  sourceUrl: "https://www.wikidata.org/wiki/Q1",
  sourceRetrievedAt: "2026-12-08T02:00:27.243Z",
  coLeadership: false,
  offices: [{ termId: "t1", type: "head_of_state", name: "President of Aland", startDate: "2020-01-02", capacity: "source_not_specified" }],
  since: "2020-01-02",
  ...more,
});
const words = (entries: LeaderListEntry[]) =>
  renderToStaticMarkup(createElement(WorldLeadersDirectoryClient, { entries })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("the leader's own name stands under the English one, with its language, and is not repeated when it is the same", () => {
  const native = { languageTag: "ru", languageLabel: "Russian", nameRole: "native" };
  assert.match(words([entry({ personNameForms: [{ ...native, value: "Ада" }] })]), /Ada Example Ада Russian Aland/);
  assert.doesNotMatch(words([entry({ personNameForms: [{ ...native, value: "Ada Example" }] })]), /Russian/);
});

test("both offices stand on one line, and a start that differs or is missing is said", () => {
  const [state] = entry({}).offices;
  const text = words([entry({ offices: [state, { ...state, termId: "t2", type: "head_of_government", startDate: "2021-03-04" }] })]);
  assert.match(text, /President of Aland Head of state and of government Jan 2, 2020 Head of government since Mar 4, 2021/);
  assert.match(words([entry({ offices: [state, { ...state, termId: "t2", type: "head_of_government", startDate: null }] })]), /Start as head of government not on record/);
});

test("an unknown start is an absence, and an interim title or a shared office is marked", () => {
  const [state] = entry({}).offices;
  const text = words([entry({ since: null, coLeadership: true, offices: [{ ...state, startDate: null, capacity: "interim" }] })]);
  assert.match(text, /co-leadership/);
  assert.match(text, /President of Aland interim/);
  assert.match(text, /Not on record/);
});
