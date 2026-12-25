import "@/components/charts/ignore-css";
import "@/components/charts/world/ignore-assets";

import assert from "node:assert/strict";
import { test } from "node:test";

import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { parse } from "node-html-parser";
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { SeatMeter, SeatStrip } from "@/components/charts/inline";
import { StateTiles } from "@/components/charts/world";
import { regimeLayer } from "@/components/charts/world/layers";
import { FactbookHeaderStrip } from "@/components/factbook/FactbookHeaderStrip";
import { SectionNav } from "@/components/SectionNav";
import { regimeMark } from "@/lib/country/regime-mark";
import { COUNTRY_SECTIONS } from "@/lib/country/sections";
import { AnswerStrip } from "./AnswerStrip";
import { CountryDirectory } from "./CountryDirectory";
import { CountryMasthead } from "./CountryMasthead";
import { CountryTabBar } from "./CountryTabBar";
import { filedUnder } from "./LetterPicker";
import { StatPair } from "./StatPair";

const render = (element: ReactElement) => parse(renderToStaticMarkup(element));
/** For parts with a country search, which asks for the router. */
const renderRouted = (element: ReactElement) => render(h(AppRouterContext.Provider, { value: {} as never }, element));
const words = (text: string) => text.replace(/\s+/g, " ").trim();

test("a name reads as one heading however it is broken", () => {
  const masthead = render(h(CountryMasthead, { name: "Saint Vincent and the Grenadines", breadcrumbs: [] }));
  const heading = masthead.querySelector("h1")!;
  assert.equal(words(heading.textContent), "Saint Vincent and the Grenadines");
  assert.ok(heading.querySelectorAll("span").length > 1);
  assert.equal(masthead.querySelector(".class-mark"), null, "no class, no color");
});

test("the class is said in words, and its mark is not read out", () => {
  const line = render(h(CountryMasthead, { name: "Chad", breadcrumbs: [], classed: { ...regimeMark("Closed Autocracy")!, by: "V-Dem" } })).querySelector(".masthead__class")!;
  assert.equal(words(line.textContent), "Closed autocracyV-Dem");
  assert.equal(line.querySelector(".class-mark")!.getAttribute("aria-hidden"), "true");
});

test("only V-Dem's own classes have a mark", () => {
  assert.equal(regimeMark("Presidential Republic"), null);
  assert.equal(regimeMark(null), null);
  assert.deepEqual(["Liberal Democracy", "Electoral Autocracy"].map((key) => regimeMark(key)?.round), [true, false]);
});

test("an answer nobody holds keeps its place", () => {
  const none = { question: "Next national election", answer: null, absence: "No national elections" };
  const strip = render(h(AnswerStrip, { answers: [{ question: "Who governs", answer: "Ana" }, { question: "Last change at the top", answer: null }, { question: "Who controls the legislature", answer: null }, none] }));
  assert.equal(strip.querySelectorAll("dt").length, 4);
  assert.match(strip.textContent, /Not on record/);
  assert.match(strip.textContent, /No national elections/);
});

test("a missing figure says so, and zero is a figure", () => {
  assert.match(render(h(StatPair, { label: "GDP", value: null })).textContent, /No source/);
  assert.equal(render(h(StatPair, { label: "Seats", value: 0 })).querySelector("dd")!.textContent, "0");
});

test("seats are printed with the majority they are read against", () => {
  assert.equal(words(render(h(SeatMeter, { name: "House", held: 48, total: 99 })).textContent), "House48 of 99, 50 needed");
  assert.throws(() => renderToStaticMarkup(h(SeatMeter, { name: "House", held: 100, total: 99 })), RangeError);
});

test("a strip of seats says every party and the majority, and draws nothing it cannot", () => {
  const chamber = { id: "a", name: "Assembly", total: 100, parties: [{ id: "x", name: "First", seats: 48 }, { id: "y", name: "Others", seats: 40, remainder: true }] };
  const strip = render(h(SeatStrip, { chamber })).querySelector("svg")!;
  assert.equal(strip.getAttribute("aria-label"), "Assembly, 100 seats: First 48, Others 40, No party reported 12. 51 make a majority.");
  assert.deepEqual(strip.querySelectorAll("rect").map((bar) => bar.getAttribute("width")), ["48%", "40%", "12%"]);
  assert.equal(render(h(SeatStrip, { chamber: { ...chamber, withheld: "No source." } })).textContent, "");
});

test("the directory files names under their own letter, and labels only unusual statuses", () => {
  assert.deepEqual(["The Gambia", "Åland", "Côte d’Ivoire"].map(filedUnder), ["G", "A", "C"]);
  const status = (label: string) => ({ label }) as never;
  const directory = render(
    h(CountryDirectory, {
      hrefPrefix: "/country",
      classedBy: "V-Dem",
      countries: [
        { slug: "gambia", name: "The Gambia", iso2: "GM", status: status("UN member state"), classed: regimeMark("Electoral Democracy") },
        { slug: "aruba", name: "Aruba", iso2: "AW", status: status("Dependency or territory"), classed: null },
      ],
    }),
  );
  assert.deepEqual(directory.querySelectorAll("section").map(({ id }) => id), ["country-letter-A", "country-letter-G"]);
  assert.deepEqual(directory.querySelectorAll("section a").map((link) => words(link.textContent)), ["Aruba, Dependency or territory", "The Gambia, Electoral democracy"]);
  // Empty letters stay in place and lead nowhere.
  const letters = directory.querySelector("nav")!;
  assert.equal(letters.querySelectorAll("a").length, 2);
  assert.equal(letters.querySelectorAll(".letter-picker__letter").length, 26);
});

test("every tile is a link that says the state and its class", () => {
  const states = [{ iso3: "URY", name: "Uruguay", href: "/country/uruguay" }, { iso3: "AND", name: "Andorra", href: "/country/andorra" }];
  const layer = regimeLayer({ values: { URY: "Liberal Democracy" }, source: "V-Dem" });
  const tiles = renderRouted(h(StateTiles, { states, layers: [layer] }));
  const links = tiles.querySelectorAll("a.state-tile");
  assert.deepEqual(links.map((link) => words(link.textContent)), ["ANDAndorra, No class on record", "URYUruguay, Liberal democracy"]);
  assert.equal(links.filter((link) => link.getAttribute("tabindex")).length, 0, "without scripts each is a stop of its own");
  assert.deepEqual(tiles.querySelectorAll(".state-tiles__key button").filter((button) => !button.textContent.endsWith("0")).map((button) => words(button.textContent)), ["Liberal democracy1", "No class on record1"]);
  const byClass = renderRouted(h(StateTiles, { states, layers: [layer], defaultView: "class" }));
  const order = byClass.querySelectorAll(".state-tiles__heading, a.state-tile").map((each) => words(each.textContent));
  assert.ok(order.indexOf("Liberal democracy") < order.indexOf("URYUruguay, Liberal democracy"), "a state is read after the name of its class");
});

test("a strip of sections marks one as current", () => {
  const nav = render(h(SectionNav, { items: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }));
  assert.deepEqual(nav.querySelectorAll("a").map((link) => link.getAttribute("href")), ["#a", "#b"]);
  assert.equal(nav.querySelectorAll("[aria-current='location']").length, 1);
});

test("the name of a country and its three pages stand outside the part of the strip that slides", () => {
  const strip = (pathname: string) => parse(renderToStaticMarkup(h(PathnameContext.Provider, { value: pathname }, h(CountryTabBar, { slug: "ardenia", name: "Ardenia" }))));
  const hrefs = (page: ReturnType<typeof strip>, list: string) => page.querySelectorAll(`${list} a`).map((link) => link.getAttribute("href"));
  const pages = ["#main-content", "/country/ardenia", "/country/ardenia/civica-data", "/country/ardenia/constitution"];
  const first = strip("/country/ardenia");
  assert.deepEqual(hrefs(first, ".section-nav__pages"), pages);
  assert.deepEqual(hrefs(first, ".section-nav__track"), COUNTRY_SECTIONS.map(({ id }) => `#${id}`));
  const other = strip("/country/ardenia/constitution");
  assert.deepEqual(hrefs(other, ".section-nav__pages"), pages);
  assert.equal(other.querySelector(".section-nav__track"), null, "another page has no sections of the first one");
  assert.equal(other.querySelector("[aria-current='page']")?.textContent, "Constitution");
});

test("the masthead's GDP says its year and whose dollars it is in", () => {
  const source = { jurisdictionId: "x", factKey: "gdp_ppp_usd_billions", canonicalSourceId: "cia_factbook", canonicalValueNumeric: 108.5, canonicalRowId: "r", canonicalRetrievedAt: null, isDisputed: false, when: "2024", differs: false };
  const strip = (more: object) => parse(renderToStaticMarkup(h(PathnameContext.Provider, { value: "/country/ardenia" }, h(FactbookHeaderStrip, { slug: "ardenia", countryName: "Ardenia", governmentTypeLabel: "", jurisdictionStatus: { includeInSovereignStateCounts: true } as never, population: null, gdpResolver: source, gdpBasis: "in 2021 dollars", ...more })))).textContent;
  assert.match(strip({}), /GDP \(PPP\)\$108\.5B2024, in 2021 dollars/);
  assert.match(strip({ gdpResolver: { ...source, canonicalSourceId: "imf_weo", when: "2031", isForecast: true }, gdpBasis: "in current international dollars" }), /forecast for 2031, in current international dollars/);
});
