import "../ignore-css";

import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ElectionRounds, ElectoralSystemDiagram, GovernmentMap, SeatBar, SeatChart, type Chamber } from ".";

const render = (element: ReactElement) => renderToStaticMarkup(element);
const text = { title: "The finding", description: "How to read it.", source: "Source: the publisher." };
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const tableOf = (html: string) => words(html.slice(html.indexOf("<table")));

const house: Chamber = {
  id: "house",
  name: "House",
  total: 99,
  parties: [
    { id: "fa", name: "Broad Front", short: "FA", seats: 48 },
    { id: "pn", name: "National Party", short: "PN", seats: 29 },
    { id: "rest", name: "Other parties", seats: 22, remainder: true },
  ],
};
const senate: Chamber = { id: "senate", name: "Senate", total: 31, parties: [{ id: "fa", name: "Broad Front", short: "FA", seats: 16 }] };

const seatsOf = (html: string, id: string) => html.match(new RegExp(`<path d="[^"]+Z" data-mark="${id}"`, "g"))?.length ?? 0;

test("two chambers draw every seat, mark a majority and share one entry per party", () => {
  const html = render(h(SeatChart, { ...text, chambers: [house, senate] }));
  assert.equal(seatsOf(html, "fa"), 64);
  assert.equal(seatsOf(html, "no-party-reported"), 15);
  assert.match(html, /48 held, 50 needed/);
  assert.match(html, /16 held, 16 needed/);
  assert.match(tableOf(html), /Broad Front 48 48.5% 16 51.6%/);
  assert.match(tableOf(html), /National Party 29 29.3% not listed not listed/);
  assert.match(tableOf(html), /No party reported not listed not listed 15 48.4%/);
});

test("every party of a chamber is named with its seats at every width", () => {
  const legend = render(h(SeatChart, { ...text, chambers: [house] })).match(/<div class="chart-legend">.*?<\/ul>/)?.[0] ?? "";
  assert.match(words(legend), /Broad Front 48 National Party 29 Other parties 22/);
});

test("an impossible composition shows open seats and the reason, and names no party", () => {
  const overfull: Chamber = { id: "u", name: "Upper house", total: 60, parties: [{ id: "a", name: "Party A", seats: 7701 }] };
  for (const html of [render(h(SeatChart, { ...text, chambers: [overfull] })), render(h(SeatBar, { ...text, chamber: overfull }))]) {
    assert.match(html, /7,701 party seats for a chamber of 60/);
    assert.match(html, /31 for a majority/);
    assert.doesNotMatch(html, /Party A|held/);
    assert.match(tableOf(html), /No party shown 60/);
  }
});

test("a chamber whose parties are withheld keeps its seats and gives the reason", () => {
  const html = render(h(SeatChart, { ...text, form: "grid", chambers: [{ ...house, withheld: "The terms do not allow it." }] }));
  assert.equal(seatsOf(html, "no-party-shown"), 99);
  assert.match(html, /The terms do not allow it\./);
  assert.doesNotMatch(html, /Broad Front/);
});

test("past eight parties the legend counts the rest together and the table names them all", () => {
  const many: Chamber = { id: "m", name: "House", total: 66, parties: Array.from({ length: 11 }, (_, i) => ({ id: `p${i}`, name: `Party ${i}`, seats: 11 - i })) };
  const html = render(h(SeatChart, { ...text, chambers: [many] }));
  assert.match(words(html), /3 smaller parties 6/);
  assert.match(tableOf(html), /Party 10 1 1.5%/);
});

test("a seat bar spans the whole chamber", () => {
  const html = render(h(SeatBar, { ...text, chamber: house }));
  assert.match(html, /48 held, 50 needed/);
  assert.match(html, /99 seats/);
  const widths = [...html.matchAll(/<rect class="chart-bar[^>]*? width="([\d.]+)%"/g)].map(([, width]) => Number(width));
  assert.ok(Math.abs(widths.reduce((sum, width) => sum + width, 0) - 100) < 0.1);
});

const rounds = {
  first: { name: "First round", shares: [{ id: "o", name: "Yamandú Orsi", short: "Orsi", share: 46.2 }, { id: "d", name: "Álvaro Delgado", share: 28.2 }, { id: "j", name: "Andrés Ojeda", share: 16.9 }, { id: "x", name: "Others", share: 8.7, remainder: true }] },
  runoff: { name: "Runoff", shares: [{ id: "o", name: "Yamandú Orsi", short: "Orsi", share: 52.1 }, { id: "d", name: "Álvaro Delgado", share: 47.9 }] },
};

test("both rounds print every share beside its candidate, with none kept for wide screens", () => {
  const html = render(h(ElectionRounds, { ...text, ...rounds, elected: "o" }));
  const names = [...html.matchAll(/<div class="rounds__name"[^>]*><b>([^<]+)<\/b>/g)].map(([, share]) => share);
  assert.deepEqual(names, ["46.2%", "16.9%", "8.7%", "28.2%", "52.1%", "47.9%"]);
  assert.match(html, /do not show where other voters went/);
  assert.match(tableOf(html), /Yamandú Orsi, elected 46.2% 52.1%/);
  assert.match(tableOf(html), /Andrés Ojeda 16.9% not a candidate/);
});

test("shares that cannot be right are not drawn", () => {
  const html = render(h(ElectionRounds, { ...text, first: { name: "First round", shares: [{ id: "a", name: "A", share: 140 }] }, runoff: rounds.runoff }));
  assert.match(html, /first round add up to 140\.0%/);
  assert.doesNotMatch(html, /<table|<svg|Withheld/);
});

test("a government map says every power in words, and says when it knows none", () => {
  const html = render(h(GovernmentMap, {
    ...text,
    bodies: [
      { id: "e", kind: "electorate", name: "The electorate" },
      { id: "s", kind: "other", name: "State parliaments", plural: true },
      { id: "k", kind: "head_of_state", name: "Monarch", origin: "Hereditary" },
      { id: "p", kind: "legislature", name: "Parliament" },
      { id: "c", kind: "judiciary", name: "Court" },
    ],
    powers: [
      { by: "e", verb: "elects", body: "p", how: "by proportional representation" },
      { by: "s", verb: "elects", body: "c", how: "half the judges" },
      { by: "k", verb: "appoints", body: "c" },
    ],
  }));
  assert.match(tableOf(html), /The electorate elects by proportional representation Parliament/);
  assert.match(tableOf(html), /State parliaments elect half the judges Court/);
  assert.match(tableOf(html), /Nobody on this map Hereditary Monarch/);
  assert.match(tableOf(html), /Nobody on this map How it is filled is not recorded State parliaments/);
});

test("an electoral diagram carries its count as a table and says the voters are invented", () => {
  const html = render(h(ElectoralSystemDiagram, { rule: "plurality" }));
  assert.match(words(html), /42% of the votes, 6 of 10 seats/);
  assert.match(html, /An invented electorate/);
  assert.match(tableOf(html), /All votes 420 350 230 1,000 votes District 1 45 35 20 Party A/);
  assert.match(tableOf(html), /Seats 6 3 1 10 seats/);
});

test("no form puts text where it would scale with the drawing", () => {
  for (const element of [h(SeatChart, { ...text, chambers: [house] }), h(SeatBar, { ...text, chamber: house }), h(ElectionRounds, { ...text, ...rounds }), h(ElectoralSystemDiagram, { rule: "list" })]) {
    assert.doesNotMatch(render(element), /<text/);
  }
});
