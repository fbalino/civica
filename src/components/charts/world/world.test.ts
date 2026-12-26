import "./ignore-assets";

import assert from "node:assert/strict";
import { test } from "node:test";

import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { monthsBetween } from "./ElectionCalendar";
import { CoverageMatrix, ElectionCalendar, incomeLayer, MembershipMap, regimeLayer, WorldMap, type Contest, type Roster } from ".";
import { gapStep } from "./CoverageMatrix";

/** The country search asks for the router. */
const render = (element: ReactElement) => renderToStaticMarkup(h(AppRouterContext.Provider, { value: {} as never }, element));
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
  assert.match(key, /Liberal democracy 1 Electoral democracy 1 Electoral autocracy 0 Closed autocracy 0 No class 1 Sovereign states 3 Territories and other land/);
  assert.match(text(html), /Taiwan is drawn but not counted/);
});

test("a country with no value is hatched, never given a class color", () => {
  const html = world(values);
  assert.match(html, /<use href="\/world\.svg#TUV" data-place="TUV"[^>]*style="fill:url\(#hatch\w+\)/);
  assert.match(html, /<use href="\/world\.svg#URY" data-place="URY"[^>]*style="fill:var\(--class-lib\)/);
});

test("a value that is not one of the publisher's classes counts as no data", () => {
  assert.match(tableOf(world({ ...values, URY: "Flawed democracy" })), /Uruguay No class/);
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
  assert.match(table, /Tuvalu No class Not classified/);
});

test("each layer brings its own finding, and the map opens with the one of the layer it shows", () => {
  const layers = [
    regimeLayer({ values, source: "S.", finding: { title: "2 of 3 states are democracies", about: "Classes of one year." } }),
    incomeLayer({ values: {}, source: "S.", finding: { title: "No state has an income group", about: "A fiscal year." } }),
  ] as const;
  const opened = (defaultLayer?: string) => text(render(h(WorldMap, { title: "Classes", description: "Every layer.", countries, scopeLabel: "Sovereign states", layers, defaultLayer })));
  assert.match(opened(), /^ 2 of 3 states are democracies Classes of one year\./);
  assert.match(opened("income"), /^ No state has an income group A fiscal year\./);
  assert.doesNotMatch(opened("income"), /democracies/);
});

test("the table files a name without its article", () => {
  const html = render(h(MembershipMap, { title: "Members", source: "S.", countries: [{ iso3: "TUV", name: "Tuvalu" }, { iso3: "BHS", name: "The Bahamas" }], scopeLabel: "States", roster: { coverage: "complete", members: [] } }));
  assert.match(tableOf(html), /The Bahamas .*Tuvalu/);
});

test("the source line names the publisher of every layer the table holds, and who counted sits behind InfoNote", () => {
  const html = world(values);
  const source = text(html.slice(html.indexOf("<figcaption"), html.indexOf("</figcaption>")));
  assert.match(source, /Regime, V-Dem\. Source: V-Dem\. Income, World Bank\. Source: World Bank\./);
  const info = html.match(/<div class="info-note__body">([\s\S]*?)<\/div>/);
  assert.ok(info, "expected InfoNote body");
  assert.match(text(info[1]), /Civica counted the sovereign states in each class\./);
});

test("names are in alphabetical order for a reader, not for a computer", () => {
  const names = ["Czechia", "Côte d’Ivoire", "Åland"].map((name, i) => ({ iso3: ["CZE", "CIV", "ALA"][i], name }));
  const html = render(h(MembershipMap, { title: "Members", source: "S.", countries: names, scopeLabel: "States", roster: { coverage: "complete", members: [] } }));
  assert.match(tableOf(html), /Åland .*Côte d’Ivoire .*Czechia/);
});

test("shapes come from a file: no outline is in the page", () => {
  const icons = /<svg[^>]*class="lucide[^>]*>.*?<\/svg>/g;
  assert.doesNotMatch(world(values).replaceAll(icons, ""), / d="/);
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
  assert.doesNotMatch(html, /Unknown|The list is partial/);
});

test("a partial roster never calls a country a non-member", () => {
  const html = membership({ coverage: "partial", members: [{ iso3: "URY" }], publishedCount: 193 });
  assert.doesNotMatch(text(html), /not a member/i);
  assert.match(text(html), /The list is partial: 1 of 193 members\. A hatched country may be a member too\./);
  assert.match(tableOf(html), /Brazil Unknown/);
  assert.match(html, /<use href="\/world\.svg#BRA" data-place="BRA"[^>]*style="fill:url\(#hatch/);
});

test("a roster that counts observers never calls them members", () => {
  const html = render(h(MembershipMap, {
    title: "Members", source: "S.", countries, scopeLabel: "Sovereign states", noun: "members and observers",
    roster: { coverage: "partial", members: [{ iso3: "URY", note: "Observer" }], publishedCount: 88 },
  }));
  assert.match(text(html), /The list is partial: 1 of 88 members and observers/);
  assert.match(tableOf(html), /Uruguay Listed member or observer\. Observer/);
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

test("a matrix turns on its side for a phone only while its groups fit beside one another", () => {
  const groups = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `g${i}`, label: `Group ${i}`, size: 3, held: { one: 2 } }));
  const draw = (count: number) => render(h(CoverageMatrix, { title: "A finding", description: "What is drawn.", source: "Civica.", unit: "facts", groupLabel: "Subject", groups: groups(count), fields: [{ id: "one", label: "On record" }] }));
  assert.match(draw(6), /world-matrix" data-turns/);
  assert.doesNotMatch(draw(11), /data-turns/);
});

test("the matrix prints and shades what is missing, and its table what is held", () => {
  assert.match(matrix(34), /data-step="3"[^>]*><i[^>]*><\/i><span[^>]*>20<\/span>/);
  assert.match(tableOf(matrix(34)), /Africa 54 34/);
  assert.match(matrix(54), /data-step="0"[^>]*><i[^>]*><\/i><span[^>]*>0<\/span>/);
});

test("a matrix of what is held prints that, out of how many, and keeps shading what is missing", () => {
  const draw = (held: number) => render(h(CoverageMatrix, { title: "A finding", description: "What is drawn.", source: "Civica.", unit: "facts", groupLabel: "Subject", counts: "held", groups: [{ id: "geo", label: "Geography", size: 11, held: { on: held } }], fields: [{ id: "on", label: "On record" }] }));
  const cell = (html: string) => text(/data-mark="geo on".*?<\/div>/.exec(html)?.[0].replace(/^[^>]*>/, "") ?? "").trim();
  assert.equal(cell(draw(11)), "11 of 11");
  assert.match(draw(11), /data-mark="geo on" data-step="0"/);
  assert.equal(cell(draw(2)), "2 of 11");
  assert.match(draw(2), /data-mark="geo on" data-step="4"/);
  assert.match(tableOf(draw(2)), /Geography 11 2/);
});

test("a cell stands in its group's row and its field's column", () => {
  const html = render(h(CoverageMatrix, {
    title: "What is missing", description: "D.", source: "S.", unit: "states", groupLabel: "Continent",
    groups: [{ id: "africa", label: "Africa", size: 54, held: { a: 54, b: 50 } }, { id: "asia", label: "Asia", size: 48, held: { a: 40, b: 48 } }],
    fields: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
  }));
  // The first row and column hold the heads.
  const cells = Object.fromEntries([...html.matchAll(/data-mark="(\w+ \w)"[^>]*style="--world-row:(\d);--world-column:(\d)/g)].map(([, id, row, column]) => [id, [Number(row), Number(column)]]));
  assert.deepEqual(cells, { "africa a": [2, 2], "africa b": [2, 3], "asia a": [3, 2], "asia b": [3, 3] });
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

/** The cell of one month, "May" of 2028, as markup. */
const cellOf = (html: string, month: string, year: number) => html.split('<li class="world-month"').slice(1).find((cell) => cell.includes(`>${month}</b>`) && cell.includes(`world-month__year">${year}<`))?.split("</div></li>")[0] ?? "";
const pieces = (cell: string) => cell.match(/<rect class="chart-bar/g)?.length ?? 0;

test("the calendar has a cell for each month from the first one to the last, also for a month without a vote", () => {
  assert.deepEqual(monthsBetween("2026-12", "2027-03"), ["2026-12", "2027-01", "2027-02"]);
  assert.deepEqual(monthsBetween("2027", "2028").length, 12);
  const html = calendar([contest("Aland", "2028-01-01")]);
  assert.equal(html.match(/<li class="world-month"/g)?.length, 24);
  assert.match(text(cellOf(html, "July", 2027)), /None known/);
  // Every January says that a year begins, and so does the first cell.
  assert.equal(html.match(/<li class="world-month" data-first=""/g)?.length, 2);
});

test("a day is written with a round mark, a month has a long one and no day, a year is never drawn", () => {
  const day = cellOf(calendar([contest("Aland", "2028-01-01")]), "January", 2028);
  assert.match(day, /data-shape="dot".*?world-month__day">1<.*?Aland/);
  const month = cellOf(calendar([contest("Aland", "2028-01")]), "January", 2028);
  assert.match(month, /data-shape="interval".*?world-month__day"><\/span>.*?Aland/);
  const year = calendar([contest("Aland", 2028)]);
  assert.doesNotMatch(year, /data-mark=/);
  assert.match(text(year), /Only the year is known 2028, 1 contest Aland legislative/);
});

test("a crowded month is seen by its number and its bar: one piece for each vote, all pieces of one size", () => {
  const html = calendar([...["A", "B", "C", "D"].map((id) => contest(id, "2028-03", { branch: "legislative" })), contest("H", "2028-03-15", { branch: "executive" }), contest("I", "2028-03-05"), contest("J", "2028-04")]);
  const [march, april] = [cellOf(html, "March", 2028), cellOf(html, "April", 2028)];
  assert.match(text(march), /March Mar 2028 6 elections/);
  assert.match(text(april), /April Apr 2028 1 election(?!s)/);
  assert.equal(pieces(march), 6);
  assert.equal(pieces(april), 1);
  const widths = [...(march + april).matchAll(/<rect class="chart-bar[^>]* width="([\d.]+)%"/g)].map(([, width]) => Number(width));
  assert.ok(widths.every((width) => Math.abs(width - 100 / 6) < 0.02), JSON.stringify(widths));
  // The days in order, then those that may be any day of the month.
  assert.match(text(march), / 5 I Legislative 15 H Legislative A Legislative B .* D /);
});

test("a vote says what it is for, without the word that every line would repeat", () => {
  const html = calendar([contest("Aland", "2028-03", { contest: "Presidential and Senate elections (indirect)" }), contest("Borduria", "2028-03"), contest("Borduria", "2028-09", { id: "again" })]);
  assert.match(text(cellOf(html, "March", 2028)), /Aland Presidential and Senate \(indirect\)/);
  // A phone leaves the kind out, except where a country votes more than once.
  assert.equal(html.match(/world-month__kind" data-needed=""/g)?.length, 2);
});

test("a contest outside the calendar is listed with its date, not dropped", () => {
  const html = text(calendar([contest("Aland", "2028-05-07"), contest("Borduria", "2032-11-02")]));
  assert.match(html, /Outside the calendar 2032, 1 contest Borduria legislative, November 2(?!, 2032)/);
});

test("a date another source gives has its own mark, under the vote and in its own month", () => {
  const html = calendar([contest("Aland", "2028-05-07", { elsewhere: [{ date: "2028-06-04", source: "A second publisher" }] }), contest("Borduria", "2028-08-01", { elsewhere: [{ date: "2028-08-02", source: "A second publisher" }] })]);
  assert.match(text(html), /Sources disagree on 2 dates Aland, legislative: May 7, 2028 \(Tentative source date\)\. A second publisher: June 4, 2028\./);
  const [may, june, august] = [cellOf(html, "May", 2028), cellOf(html, "June", 2028), cellOf(html, "August", 2028)];
  assert.match(may, /data-shape="tick".*?A second publisher: June 4, 2028/);
  assert.match(text(june), /4 Aland A second publisher, for the vote on May 7, 2028/);
  // It is one vote: the other month neither counts it nor says that it has none.
  assert.equal(pieces(june), 0);
  assert.doesNotMatch(text(june), /None on record|1 vote/);
  assert.equal(august.match(/data-shape="tick"/g)?.length, 1, "in the same month it is said once");
  assert.match(text(html), /Another source’s date/);
  // Safari and Firefox do not read calc() in an attribute.
  assert.doesNotMatch(html, /"calc\(/);
  assert.match(tableOf(html), /Aland Legislative May 7, 2028 Tentative source date\. A second publisher: June 4, 2028/);
});

test("sources that agree are named, and nothing says they disagree", () => {
  const html = calendar([contest("Aland", "2028-05-07", { elsewhere: [{ date: "2028-05-07", source: "Wikidata" }] })]);
  assert.doesNotMatch(text(html), /disagree/);
  assert.doesNotMatch(html, /data-shape="tick"/);
  assert.match(tableOf(html), /Tentative source date\. Wikidata: May 7, 2028/);
});

test("a contest with a branch takes its color, and a past one stays pale", () => {
  const html = calendar([contest("Aland", "2028-05-07", { branch: "legislative" }), contest("Borduria", "2028-06-07", { branch: "executive", contest: "Presidential" })]);
  assert.match(cellOf(html, "May", 2028), /<rect[^>]*fill="var\(--branch-leg\)".*data-shape="dot" style="--chart-mark:var\(--branch-leg\)"/);
  assert.match(cellOf(html, "June", 2028), /<rect[^>]*fill="var\(--branch-exec\)".*data-shape="dot" style="--chart-mark:var\(--branch-exec\)"/);
  assert.match(text(html), /Day Presidential Legislative/);
});

test("a tentative date is an open mark, a past one is pale, and the key says both", () => {
  const html = render(h(ElectionCalendar, {
    title: "Elections", description: "Next.", source: "S.", from: "2027", to: "2029",
    marker: { date: "2028-01-01", label: "Read on January 1, 2028" },
    contests: [contest("Past", "2027-05-07"), contest("Open", "2028-05-07", { tentative: true }), contest("Month", "2028-06", { tentative: true })],
  }));
  assert.match(cellOf(html, "May", 2027), /data-past="".*data-shape="dot" style="--chart-mark:var\(--mark-soft\)"/);
  assert.match(cellOf(html, "May", 2028), /data-shape="ring" style="--chart-mark:var\(--mark\)"/);
  assert.match(cellOf(html, "June", 2028), /data-shape="frame"/);
  assert.match(text(html), /Day Day, tentative Month only, tentative Already past/);
  // The day the records were read stands in its own month.
  assert.match(text(cellOf(html, "January", 2028)), /Read on January 1, 2028/);
  assert.equal(html.match(/Read on January 1, 2028/g)?.length, 1);
});
