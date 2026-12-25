import "../ignore-css";

import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ElectionRounds, ElectoralSystemComparison, ElectoralSystemDiagram, GovernmentMap, SeatBar, SeatBarCell, SeatChart, type Chamber } from ".";
import { SeatStrip } from "../inline";
import { readChamber } from "./chamber";
import { planChambers, TICK } from "./seating";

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

/** Seats drawn for a party: one dot, or one ring, each. */
const seatsOf = (html: string, id: string) =>
  [...html.matchAll(new RegExp(`<g class="seat-bloc" data-mark="${id}"[^>]*>(?:<use[^>]*></use>)*<path[^>]* d="([^"]+)"|<path class="seat-bloc seat-bloc--open" data-mark="${id}"[^>]* d="([^"]+)"`, "g"))]
    .flatMap(([, filled, open]) => (filled ?? open).match(/M/g) ?? []).length;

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

test("seats stand where the layout puts them, from the largest party at the left", () => {
  const html = render(h(SeatChart, { ...text, form: "grid", chambers: [senate] }));
  // Three rows, filled column by column: the 16th seat opens the sixth column and the first empty one follows it.
  assert.match(html, /<g class="seat-bloc" data-mark="fa"[^>]*>.*?<path[^>]* d="M0\.5 0\.5h\.01M0\.5 1\.5h\.01M0\.5 2\.5h\.01M1\.5 0\.5h\.01[^"]*M5\.5 0\.5h\.01"/);
  assert.match(html, /<path class="seat-bloc seat-bloc--open" data-mark="no-party-reported"[^>]* d="M5\.08 1\.5a0\.42 0\.42 0 1 0 0\.84 0/);
  // The line steps round the 16th seat, the last one a majority needs.
  assert.match(html, /<path class="seat-majority" d="M6 -0\.55V1H5V3"/);
});

test("a bracket spans the seats the largest party is short, and only then", () => {
  const html = render(h(SeatChart, { ...text, chambers: [house] }));
  const [, from] = html.match(/<path class="seat-bracket"[^>]* d="M([\d.]+) /) ?? [];
  const [, to] = html.match(/<path class="seat-bracket"[^>]* 0 0 1 ([\d.]+) /) ?? [];
  assert.ok(Number(to) - Number(from) > 0.15, `two seats short must show, got ${Number(to) - Number(from)} seat widths`);
  // It ends at the head of the majority line.
  assert.match(html, new RegExp(`class="seat-majority" d="[^"]*L${to} `));
  assert.doesNotMatch(render(h(SeatChart, { ...text, chambers: [senate] })), /seat-bracket/);
});

test("a council nobody can win has no majority marked", () => {
  const council: Chamber = { id: "c", name: "Council", total: 151, noMajority: true, parties: [{ id: "m", name: "Appointed members", seats: 150, remainder: true }] };
  const html = render(h(SeatChart, { ...text, chambers: [council] }));
  assert.doesNotMatch(html, /seat-majority|for a majority|needed/);
  assert.match(words(html), /151 seats/);
});

test("every party is listed under its chamber with its seats and its share", () => {
  const html = render(h(SeatChart, { ...text, chambers: [house] }));
  const list = html.match(/<ul class="seat-list">.*?<\/ul>/)?.[0] ?? "";
  assert.match(words(list), /Broad Front FA 48 48\.5% National Party PN 29 29\.3% Other parties 22 22\.2%/);
  assert.match(words(html), /99 seats/);
  // The second party's slot is pale, so its seats and its key have an edge.
  assert.equal(list.match(/data-edge=""/g)?.length, 1);
  assert.match(html, /seat-bloc__edge/);
});

test("an impossible composition shows open seats and the reason, and names no party", () => {
  const overfull: Chamber = { id: "u", name: "Upper house", total: 60, parties: [{ id: "a", name: "Party A", seats: 7701 }] };
  for (const html of [render(h(SeatChart, { ...text, chambers: [overfull] })), render(h(SeatBar, { ...text, chamber: overfull }))]) {
    assert.match(html, /7,701 party seats for a chamber of 60/);
    assert.match(html, /31 for a majority/);
    assert.doesNotMatch(html, /Party A|held/);
    assert.match(tableOf(html), /Parties not shown 60 $/);
    assert.ok(html.indexOf("7,701 party seats") > html.indexOf('class="chart-figure__off"'), "the reason is ordinary text, outside the drawing");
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
  assert.deepEqual(widths, [48.48, 29.3, 22.22]);
  assert.match(html, /<g class="chart-rule"><line x1="50\.51%"/, "after the 50th of 99 seats");
});

const rounds = {
  first: { name: "First round", shares: [{ id: "o", name: "Yamandú Orsi", short: "Orsi", share: 46.2 }, { id: "d", name: "Álvaro Delgado", share: 28.2 }, { id: "j", name: "Andrés Ojeda", share: 16.9 }, { id: "x", name: "Others", share: 8.7, remainder: true }] },
  runoff: { name: "Runoff", shares: [{ id: "o", name: "Yamandú Orsi", short: "Orsi", share: 52.1 }, { id: "d", name: "Álvaro Delgado", share: 47.9 }] },
};

test("both rounds print every share beside its candidate, with none kept for wide screens", () => {
  const html = render(h(ElectionRounds, { ...text, ...rounds, elected: "o" }));
  const names = [...html.matchAll(/<div class="rounds__name chart-layer" data-layouts="(\w+)"[^>]*><span>[^<]*<\/span><b>([^<]+)<\/b>/g)];
  const shares = (layout: string) => names.filter(([, at]) => at === layout).map(([, , share]) => share);
  assert.deepEqual(shares("roomy"), ["46.2%", "16.9%", "8.7%", "28.2%", "52.1%", "47.9%"]);
  // What a phone has no room for over the bar is listed under it.
  const listed = html.slice(html.indexOf('class="chart-legend"'), html.indexOf("<table"));
  for (const share of ["46.2%", "16.9%", "8.7%", "28.2%"]) assert.ok(shares("narrow").includes(share) || listed.includes(share), share);
  assert.match(html, /do not show where other voters went/);
  assert.match(tableOf(html), /Yamandú Orsi, elected 46.2% 52.1%/);
  assert.match(tableOf(html), /Andrés Ojeda 16.9% not listed/);
});

test("each round stacks to one hundred, the finalists from opposite ends and the first round at the left", () => {
  const html = render(h(ElectionRounds, { ...text, ...rounds }));
  const [first, runoff] = html.includes("rounds__bar") ? [html.split('class="rounds__bar" data-side="first"')[1].split("</svg>")[0], html.split('class="rounds__bar" data-side="runoff"')[1].split("</svg>")[0]] : ["", ""];
  const bars = (column: string) => [...column.matchAll(/<g data-mark="(\w)"><rect[^>]* x="([\d.]+)%" width="([\d.]+)%"/g)].map(([, id, x, width]) => [id, Number(x), Number(width)]);
  assert.deepEqual(bars(first), [["o", 0, 46.2], ["j", 46.2, 16.9], ["x", 63.1, 8.7], ["d", 71.8, 28.2]]);
  assert.deepEqual(bars(runoff), [["o", 0, 52.1], ["d", 52.1, 47.9]]);
  assert.match(html, /<path class="chart-area rounds__band"[^>]* d="M71\.8 0L52\.1 100H100L100 0Z"[^>]* data-mark="d"/);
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
  assert.match(tableOf(html), /Parliament The electorate elects by proportional representation/);
  assert.match(tableOf(html), /Court State parliaments elect half the judges; Monarch appoints/);
  assert.match(tableOf(html), /Monarch Hereditary/);
  assert.match(tableOf(html), /State parliaments How it is filled is not recorded/);
});

test("everything a government map draws is also in its table", () => {
  const html = render(h(GovernmentMap, {
    ...text,
    bodies: [
      { id: "e", kind: "electorate", name: "The electorate" },
      { id: "a", kind: "legislature", name: "Assembly", facts: ["Five-year terms"], chambers: [{ name: "Senate", seats: 31 }, { name: "House", seats: 99 }] },
    ],
    powers: [{ by: "e", verb: "elects", body: "a" }],
  }));
  assert.match(tableOf(html), /Assembly The electorate elects Five-year terms; Senate: 31 seats; House: 99 seats/);
  assert.match(html, /<b>Senate<\/b><span>31 seats<\/span>/);
});

test("boxes and lines stand where the layout puts them", () => {
  const html = render(h(GovernmentMap, {
    ...text,
    bodies: [{ id: "e", kind: "electorate", name: "Voters" }, { id: "p", kind: "executive", name: "President" }, { id: "a", kind: "legislature", name: "Assembly" }],
    powers: [{ by: "e", verb: "elects", body: "p" }, { by: "e", verb: "elects", body: "a" }],
  }));
  assert.deepEqual([...html.matchAll(/<div class="govmap-cell" style="margin-left:([\d.]+)%;width:([\d.]+)%">/g)].map(([, left, width]) => [Number(left), Number(width)]), [[0, 100], [0, 47.5], [52.5, 47.5]]);
  assert.deepEqual([...html.matchAll(/<div class="govmap-arrival"[^>]*margin-left:([\d.]+)%/g)].map(([, left]) => Number(left)), [1.5, 54]);
});

test("advice does not fill a body", () => {
  const html = render(h(GovernmentMap, {
    ...text,
    bodies: [{ id: "c", kind: "other", name: "Law councils", plural: true }, { id: "k", kind: "judiciary", name: "Court" }],
    powers: [{ by: "c", verb: "advises on", body: "k" }],
  }));
  assert.match(tableOf(html), /Court How it is filled is not recorded Law councils/);
  assert.match(words(html), /advise on/);
  assert.doesNotMatch(words(html), /advies/);
});

test("an electoral diagram carries its count as a table and says the voters are invented", () => {
  const html = render(h(ElectoralSystemDiagram, { rule: "plurality" }));
  assert.match(words(html), /party A gets 42% of the votes and 6 of 10 seats/);
  assert.match(html, /1,000 invented ballots/);
  assert.match(tableOf(html), /All votes 420 350 230 1,000 votes District 1 45 35 20 Party A/);
  assert.match(tableOf(html), /Seats 6 3 1 10 seats/);
  assert.match(html, /<div class="ballots-bar__part" data-mark="A" style="[^"]*flex-grow:420">/);
  assert.match(words(render(h(ElectoralSystemDiagram, { rule: "two-round" }))), /the left one is its first count and the right one its last/);
});

test("no form puts text where it would scale with the drawing", () => {
  for (const element of [h(SeatChart, { ...text, chambers: [house] }), h(SeatBar, { ...text, chamber: house }), h(ElectionRounds, { ...text, ...rounds }), h(ElectoralSystemDiagram, { rule: "list" })]) {
    assert.doesNotMatch(render(element), /<text/);
  }
});

test("power is drawn from the body that acts: its line first, the arrow last", () => {
  const html = render(h(GovernmentMap, {
    ...text,
    bodies: [{ id: "e", kind: "electorate", name: "Voters" }, { id: "p", kind: "executive", name: "President" }, { id: "a", kind: "legislature", name: "Assembly" }, { id: "c", kind: "judiciary", name: "Court" }],
    powers: [{ by: "e", verb: "elects", body: "p" }, { by: "e", verb: "elects", body: "a" }, { by: "p", verb: "nominates", body: "c" }, { by: "a", verb: "approves", body: "c" }],
  }));
  const at = (pattern: RegExp) => [...html.matchAll(pattern)].map(([, value]) => Number(value));
  const lines = at(/class="govmap-(?:riser|track)" data-mark="p"[^>]*--at:([\d.]+)/g);
  const [arrow] = at(/class="govmap-arrival" data-mark="p"[^>]*--at:([\d.]+)/g);
  assert.ok(lines.length > 0 && lines.every((line) => line < arrow), `${lines} before ${arrow}`);
  // A line has the color of the body that acts, a box that of its own branch.
  assert.match(html, /class="govmap-arrival" data-mark="p"[^>]*--chart-mark:var\(--branch-exec\)/);
  assert.match(html, /class="govmap-body" data-kind="judiciary"[^>]*--chart-mark:var\(--branch-jud\)/);
});

test("seats are one size across the figures of a comparison", () => {
  const vars = (html: string) => ["--seats-widest", "--wide-left", "--wide-right"].map((name) => html.match(new RegExp(`${name}:([\\d.]+)`))?.[1]);
  const [first, second] = [
    render(h(SeatChart, { ...text, chambers: [house], alongside: [senate] })),
    render(h(SeatChart, { ...text, chambers: [senate], alongside: [house] })),
  ];
  assert.deepEqual(vars(first), vars(second));
  // A small arc may not hold the number of seats, so it stands with the name.
  assert.match(words(second), /Senate 31 seats/);
  assert.doesNotMatch(second, /seat-chamber__count/);
  // Only its own chamber is drawn.
  assert.equal(seatsOf(second, "fa"), 16);
  assert.doesNotMatch(second, /National Party/);
});

test("nobody is measured against a majority the record cannot settle", () => {
  const label = (chamber: Parameters<typeof SeatChart>[0]["chambers"][0]) => words(render(h(SeatChart, { ...text, chambers: [chamber] })));
  const open = { id: "o", name: "Open", total: 10, parties: [{ id: "a", name: "Front", seats: 4 }] };
  // Six seats without a party could all be its own.
  assert.match(label(open), /6 for a majority/);
  assert.doesNotMatch(label(open), /4 held/);
  assert.doesNotMatch(render(h(SeatChart, { ...text, chambers: [open] })), /seat-bracket/);
  assert.match(label({ ...open, parties: [...open.parties, { id: "b", name: "Rest", seats: 5 }] }), /6 for a majority/);
});

test("the seats of a vote are drawn as won: as many as were voted on, with the date and no majority", () => {
  // An invented upper house of 248, where 125 seats were up.
  const councillors: Chamber = { id: "u", name: "House of Councillors", total: 248, won: { votedOn: "2025-07-20", covers: "part", newer: null }, parties: [{ id: "a", name: "Party A", seats: 70 }, { id: "b", name: "Party B", seats: 55 }] };
  const html = render(h(SeatChart, { ...text, chambers: [councillors] }));
  assert.equal(seatsOf(html, "a") + seatsOf(html, "b"), 125);
  assert.match(words(html), /House of Councillors, seats voted on in July 2025 125 seats/);
  assert.doesNotMatch(html, /seat-majority|seat-bracket|for a majority|No party reported|248/);
  const strip = render(h(SeatStrip, { chamber: councillors }));
  assert.doesNotMatch(strip, /make a majority|seat-meter__line/);
  assert.match(strip, /seats voted on in July 2025, 125 seats/);
});

test("vacant seats are drawn open under their own name, and leave the majority measured on all the seats", () => {
  const html = render(h(SeatChart, { ...text, chambers: [{ id: "h", name: "House", total: 80, vacant: { seats: null, words: "24 seats stay empty", majority: null }, parties: [{ id: "a", name: "Party A", seats: 17 }, { id: "b", name: "Party B", seats: 39 }] }] }));
  assert.match(tableOf(html), /Vacant 24 30\.0%/);
  assert.equal(seatsOf(html, "vacant"), 24);
  assert.match(html, /39 held, 41 needed/);
  assert.doesNotMatch(html, /No party reported/);
});

test("only seats decide which parties are counted together, whatever color they got", () => {
  // The lower house spends the eight colors, so the largest groups of the upper one get none.
  const lower: Chamber = { id: "l", name: "Lower", total: 80, parties: Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `Party ${i}`, seats: 10 })) };
  const upper: Chamber = { id: "u", name: "Upper", total: 71, parties: [["p0", 30], ["x", 22], ["y", 8], ["p1", 3], ["p2", 1], ["z", 1], ["w", 1], ["v", 1], ["p3", 2], ["p4", 2]].map(([id, seats]) => ({ id: String(id), name: `Party ${id}`, seats: Number(seats) })) };
  const html = render(h(SeatChart, { ...text, chambers: [lower, upper] }));
  const list = words(html.match(/<ul class="seat-list">.*?<\/ul>/g)?.[1] ?? "");
  assert.match(list, /Party x 22/);
  assert.match(list, /Party y 8/);
  // Parties with as many seats stand together: all four with one seat, though one of them has a color.
  assert.match(list, /4 smaller parties 4/);
  assert.doesNotMatch(list, /Party p2|Party z/);
  const named = [...list.matchAll(/Party \w+ (\d+)/g)].map(([, seats]) => Number(seats));
  assert.ok(Math.min(...named) > 1, "nobody in the group has more seats than somebody named");
});

test("a bar in a list names every party, folds the smaller ones, and claims no majority", () => {
  const parties = [["a", 40], ["b", 30], ["c", 20], ["d", 6], ["e", 4]].map(([id, seats]) => ({ id: String(id), name: `Party ${id}`, seats: Number(seats) }));
  const html = render(h(SeatBarCell, { chamber: { id: "x", name: "House", total: 100, parties } }));
  const folded = html.slice(html.indexOf("<details"));
  assert.match(words(html), /Party a 40 .*Party c 20 .*2 more .*Party d 6 .*Party e 4/);
  assert.doesNotMatch(words(folded), /Party c/);
  assert.doesNotMatch(html, /needed/);
  assert.equal((html.match(/<rect/g) ?? []).length, 5);
  // Folding one party would take as much room as naming it.
  assert.doesNotMatch(render(h(SeatBarCell, { chamber: { id: "x", name: "House", total: 96, parties: parties.slice(0, 4) } })), /<details/);
});

test("the comparison of rules gives the seats the diagrams give", () => {
  const html = render(h(ElectoralSystemComparison, { hrefFor: (rule) => `#${rule}` }));
  assert.match(words(html), /party A anything from 4 to 10 of 10 seats/);
  const table = tableOf(html);
  assert.match(table, /Share of the votes 42% 35% 23%/);
  assert.match(table, /First past the post 6 seats 3 seats 1 seat/);
  assert.match(table, /List proportional representation 4 seats 4 seats 2 seats/);
  assert.match(html, /href="#plurality"/);
});

test("a seat bar names who holds the seats when told, and keeps a count beside a line that cuts its block", () => {
  const chamber = { id: "c", name: "Assembly", total: 577, parties: [{ id: "l", name: "Left", seats: 180 }, { id: "m", name: "Middle bloc", seats: 159 }, { id: "r", name: "Right", seats: 142 }, { id: "o", name: "Others", seats: 96, remainder: true }] };
  const html = renderToStaticMarkup(h(SeatBar, { title: "T", description: "D", source: "S", chamber, majority: "Left holds 180, 289 needed" }));
  assert.match(html, /Left holds 180, 289 needed/);
  assert.doesNotMatch(html, /180 held/);
  // The majority line stands over the middle block. Its count starts where the block does, so a phone prints it too.
  const label = html.match(/<[^>]*class="[^"]*chart-label[^"]*"[^>]*>(?:(?!chart-label)[^])*?159/)?.[0] ?? "";
  assert.match(label, /left:\s*31\.\d+%|--x:\s*31\.\d+/);
});

test("no two parties named in one chamber share a color while its slots last", () => {
  const lower: Chamber = { id: "l", name: "Lower", total: 460, parties: [["a", 315], ["b", 49], ["c", 36], ["d", 28], ["e", 15], ["f", 11], ["g", 4], ["h", 1], ["i", 1]].map(([id, seats]) => ({ id: String(id), name: `Party ${id}`, seats: Number(seats) })) };
  const upper: Chamber = { id: "u", name: "Upper", total: 117, parties: [["a", 39], ["x", 22], ["d", 17], ["e", 14], ["y", 8], ["c", 7], ["g", 3], ["z", 3], ["w", 2], ["f", 1], ["v", 1]].map(([id, seats]) => ({ id: String(id), name: `Party ${id}`, seats: Number(seats) })) };
  const html = render(h(SeatChart, { ...text, chambers: [lower, upper] }));
  const keys = (html.match(/<ul class="seat-list">.*?<\/ul>/g) ?? []).map((list) => [...list.matchAll(/--chart-mark:\s*([^;"]+)/g)].map(([, color]) => color));
  assert.deepEqual(keys.map((colors) => [colors.length, new Set(colors).size]), [[8, 8], [9, 9]]);
  // A party keeps its color from one chamber to the other.
  assert.equal(keys[0][0], keys[1][0]);
});

test("no name stands across the bracket of the seats a party is short", () => {
  // Small, so a seat is large and the bracket stands well off the arc: 17 held, 41 needed.
  const chamber: Chamber = { id: "h", name: "House", total: 80, parties: [["Alpha", 17], ["Beta", 15], ["Gamma", 8], ["Delta", 8], ["Epsilon", 32]].map(([name, seats]) => ({ id: String(name), name: String(name), seats: Number(seats), remainder: name === "Epsilon" || undefined })) };
  const html = render(h(SeatChart, { ...text, chambers: [chamber] }));
  const [plan] = planChambers([{ total: 80, blocs: readChamber(chamber).blocs, majorityText: "17 held, 41 needed", bracket: [17 / 80, 41 / 80] }], "hemicycle");
  const reach = ({ x, y }: { x: number; y: number }) => Math.hypot(x - plan.plan.hollow!.cx, y - plan.plan.hollow!.cy);
  const beta = plan.wide.labels.find(({ id }) => id === "Beta")!;
  assert.ok(reach(beta) >= plan.plan.width / 2 + TICK - 0.05, "a name under the bracket stands outside it");
  assert.ok(Math.abs(reach(plan.wide.labels.find(({ id }) => id === "Alpha")!) - plan.plan.width / 2) < 0.05, "the others keep to the arc");
  assert.match(html, /seat-bracket/);
});
