import "./ignore-assets";

import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CoverageMatrix, ElectionCalendar, incomeLayer, MembershipMap, regimeLayer, WorldMap, type Contest, type Roster } from ".";
import { gapStep } from "./CoverageMatrix";

const render = (element: ReactElement) => renderToStaticMarkup(element);
/** Text as a reader meets it, tags removed. */
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const tableOf = (html: string) => text(html.slice(html.indexOf("<table"), html.indexOf("</table>")));

const countries = [
  { iso3: "URY", name: "Uruguay", href: "/country/uruguay" },
  { iso3: "BRA", name: "Brazil" },
  { iso3: "TUV", name: "Tuvalu" },
  { iso3: "TWN", name: "Taiwan", uncounted: true },
];
const world = (values: Record<string, string | null>) =>
  render(
    h(WorldMap, {
      title: "Regimes",
      description: "Four classes.",
      countries,
      scopeLabel: "Sovereign states",
      layers: [regimeLayer({ values, source: "Source: V-Dem." }), incomeLayer({ values: { BRA: "Upper middle income" }, source: "Source: World Bank." })],
    }),
  );
const values = { URY: "Liberal Democracy", BRA: "Electoral Democracy", TUV: null, TWN: "Liberal Democracy" };

test("the key counts every state once, and leaves out what is not counted", () => {
  const html = world(values);
  const key = text(html.slice(html.indexOf('class="world__key"')));
  assert.match(key, /Liberal democracy 1 Electoral democracy 1 Electoral autocracy 0 Closed autocracy 0 Not coded 1 Sovereign states 3/);
  assert.match(text(html), /Taiwan is drawn but not counted/);
});

test("a country with no value is hatched, never given a class colour", () => {
  const html = world(values);
  assert.match(html, /<use href="\/world\.svg#TUV" data-place="TUV" style="fill:url\(#hatch\w+\)"/);
  assert.match(html, /<use href="\/world\.svg#URY" data-place="URY" style="fill:var\(--chart-regime-liberal-democracy\)"/);
});

test("a value that is not one of the publisher's classes counts as no data", () => {
  assert.match(tableOf(world({ ...values, URY: "Flawed democracy" })), /Uruguay Not coded/);
});

test("land outside the scope is drawn, but cannot be picked and carries no pattern", () => {
  const html = world(values);
  assert.match(html, /<use href="\/world\.svg#other">/);
  assert.match(html, /<use href="\/world\.svg#ARG">/);
  assert.doesNotMatch(html, /data-place="ARG"/);
});

test("the table gives every country its value in every layer", () => {
  const table = tableOf(world(values));
  assert.match(table, /Country Regime, V-Dem Income, World Bank/);
  assert.match(table, /Brazil Electoral democracy Upper middle income/);
  assert.match(table, /Tuvalu Not coded Not classified/);
});

test("shapes come from a file: no outline is in the page", () => {
  assert.doesNotMatch(world(values), / d="/);
});

test("without scripts the map is drawn and no control promises what it cannot do", () => {
  const html = world(values);
  assert.doesNotMatch(html, /role="application"/);
  assert.doesNotMatch(html, /Select a country on the map/);
  assert.match(html, /<button type="button" disabled=""/);
});

const membership = (roster: Roster) =>
  render(h(MembershipMap, { title: "Members", source: "Source: the organization.", countries, scopeLabel: "Sovereign states", roster }));

test("a complete roster says who is not a member", () => {
  const html = membership({ coverage: "complete", members: [{ iso3: "URY", note: "Joined 1945" }] });
  assert.match(tableOf(html), /Brazil Not a member/);
  assert.match(tableOf(html), /Uruguay Member\. Joined 1945/);
  assert.doesNotMatch(html, /Not recorded|Part of the roster/);
});

test("a partial roster never calls a country a non-member", () => {
  const html = membership({ coverage: "partial", members: [{ iso3: "URY" }], publishedCount: 193 });
  assert.doesNotMatch(text(html), /not a member/i);
  assert.match(text(html), /Part of the roster: 1 of 193 members are on record here\. A hatched country may be a member too\./);
  assert.match(tableOf(html), /Brazil Not recorded/);
  assert.match(html, /<use href="\/world\.svg#BRA" data-place="BRA" style="fill:url\(#hatch/);
});

test("a member that is not on the map is not lost silently", () => {
  assert.match(text(membership({ coverage: "complete", members: [{ iso3: "URY" }, { iso3: "ZZZ" }] })), /1 entry is not on the map/);
});

const matrix = (held: number) =>
  render(
    h(CoverageMatrix, {
      title: "What is missing",
      description: "By continent.",
      source: "Source: Civica Atlas.",
      unit: "states",
      groupLabel: "Continent",
      groups: [{ id: "africa", label: "Africa", size: 54, held: { literacy: held } }],
      fields: [{ id: "literacy", label: "Literacy" }],
    }),
  );

test("the matrix prints and shades what is missing, and its table what is held", () => {
  assert.match(matrix(34), /data-step="3"[^>]*><span[^>]*>20<\/span>/);
  assert.match(tableOf(matrix(34)), /Africa 54 34/);
  assert.match(matrix(54), /data-step="0"[^>]*><span[^>]*>0<\/span>/);
});

test("one missing record is never shown as a full cell, and only an empty one passes a half", () => {
  assert.equal(gapStep(0, 200), 0);
  assert.equal(gapStep(1, 200), 1);
  assert.equal(gapStep(6, 12), 3);
  assert.equal(gapStep(7, 12), 4);
  assert.equal(gapStep(12, 12), 4);
});

test("a count that cannot be true stops the page being built", () => {
  assert.throws(() => matrix(55), /Africa, Literacy: 55 of 54/);
});

const contest = (id: string, date: Contest["date"], more: Partial<Contest> = {}): Contest => ({ id, country: id, contest: "Legislative", date, basis: "Tentative source date", ...more });
const calendar = (contests: Contest[]) =>
  render(h(ElectionCalendar, { title: "Elections", description: "Next.", source: "Source: Civica Atlas.", contests, from: "2027", to: "2029" }));

test("a day is a dot, a month is a bar as long as the month, a year is never drawn", () => {
  const day = calendar([contest("Aland", "2028-01-01")]);
  assert.match(day, /<circle/);
  assert.doesNotMatch(day, /<rect/);
  const month = calendar([contest("Aland", "2028-01")]);
  assert.match(month, /<rect[^>]*x="49\.93%" width="4\.24%"/);
  assert.doesNotMatch(month, /<circle/);
  const year = calendar([contest("Aland", 2028)]);
  assert.doesNotMatch(year, /<circle|<rect/);
  assert.match(text(year), /Only the year is known 2028 1 Aland legislative/);
});

test("a contest outside the calendar is listed with its date, not dropped", () => {
  const html = text(calendar([contest("Aland", "2028-05-07"), contest("Borduria", "2032-11-02")]));
  assert.match(html, /Outside the calendar, or known only by the year 2032 1 Borduria legislative, Nov 2, 2032/);
});

test("sources that disagree are named with their dates", () => {
  const html = calendar([contest("Aland", "2028-05-07", { elsewhere: [{ date: "2028-06-04", source: "A second publisher" }] })]);
  assert.match(text(html), /sources disagree on one contest Aland, legislative: May 7, 2028 here \(tentative source date\)\. A second publisher: Jun 4, 2028\./);
  assert.match(html, /chart-dot--hollow/);
  assert.match(tableOf(html), /Aland Legislative May 7, 2028 Tentative source date\. A second publisher: Jun 4, 2028/);
});
