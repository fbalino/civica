import "@/components/charts/ignore-css";

import assert from "node:assert/strict";
import { test } from "node:test";

import { parse } from "node-html-parser";
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import sample from "@/app/design-system/registry/fixtures/almanac.json";
import { buildAlmanac, leavesInOrder } from "@/lib/almanac/build";
import { findFacts, type FactPlace } from "@/lib/almanac/find";
import { COUNTRY_SECTIONS } from "@/lib/country/sections";
import { getFactKey } from "@/lib/factbook/reconcile/fact-keys";
import { resolveFromRows } from "@/lib/factbook/reconcile/resolver";
import type { FactRow } from "@/lib/factbook/reconcile/types";
import { Almanac } from "./Almanac";
import { ThumbIndex } from "./ThumbIndex";

const render = (element: ReactElement) => parse(renderToStaticMarkup(element));
const page = render(h(Almanac, { place: "Uruguay", sections: sample.sections, retrievedAt: "2026-01-23" }));
const ids = page.querySelectorAll("[id]").map((element) => element.id);

test("the server's page holds every value once, at its own anchor", () => {
  const { subjects } = buildAlmanac(sample.sections);
  const expected = subjects.flatMap(leavesInOrder).map(({ id }) => id);
  assert.deepEqual(page.querySelectorAll("[data-fact]").map(({ id }) => id).sort(), [...expected].sort());
  assert.equal(new Set(ids).size, ids.length, "two elements share an anchor");
});

test("no subject is a region under the same name as a part of the country's page", () => {
  const regions = page.querySelectorAll(".almanac-subject").map((subject) => subject.getAttribute("aria-label")!);
  assert.ok(regions.includes("Almanac: Government"), regions.join(", "));
  assert.equal(new Set([...regions, ...COUNTRY_SECTIONS.map(({ label }) => label)]).size, regions.length + COUNTRY_SECTIONS.length);
});

test("old links to a section or a heading still lead somewhere", () => {
  for (const id of ["geography", "people", "government", "geography--land-use", "people--population", "environment--climate", "space", "terrorism"]) {
    assert.ok(ids.includes(id), id);
  }
});

test("a gap in the source is said, and says what it does not mean", () => {
  const words = page.querySelector(".almanac-missing")!.textContent;
  assert.match(words, /prints nothing for Uruguay under .*Space/);
  assert.match(words, /gap in the source/);
});

test("long text and folded themes are whole in the server's page, behind named buttons", () => {
  const long = page.querySelectorAll(".long-text");
  assert.ok(long.length > 0);
  for (const text of long) {
    const button = text.querySelector("button")!;
    assert.match(button.getAttribute("aria-label")!, /^Show all: \S/);
    assert.equal(button.getAttribute("aria-expanded"), "false");
    assert.ok(ids.includes(button.getAttribute("aria-controls")!));
  }
  assert.match(page.textContent, /Supreme Court of Justice/);
});

test("the index leaves the server as a landmark of plain links, every one a stop for the keyboard", () => {
  const nav = page.querySelector("nav")!;
  assert.equal(nav.getAttribute("aria-label"), "Almanac subjects");
  const links = nav.querySelectorAll("a");
  for (const link of links) assert.ok(ids.includes(link.getAttribute("href")!.slice(1)), link.getAttribute("href"));
  assert.equal(links.filter((link) => link.getAttribute("tabindex")).length, 0, "arrow keys need scripts");
  assert.equal(nav.querySelectorAll("[aria-current]").length, 1);
  assert.equal(nav.querySelector(".thumb-index__strip")!.getAttribute("aria-hidden"), "true");
});

test("a tab is as long as its subject, and places keep their share", () => {
  const nav = render(
    h(ThumbIndex, { label: "Parts", unit: ["entry", "entries"], subjects: [{ id: "a", label: "A", count: 30, themes: [{ id: "a1", label: "A1", at: 0 }, { id: "a2", label: "A2", at: 0.5 }], marks: [0.25] }, { id: "b", label: "B", count: 1, themes: [] }] }),
  );
  assert.deepEqual(nav.querySelectorAll("[data-segment]").map((segment) => segment.getAttribute("style")), ["--thumb-count:30", "--thumb-count:1"]);
  assert.equal(nav.querySelector(".thumb-index__tick")!.getAttribute("style"), "top:50%");
  assert.equal(nav.querySelector(".thumb-index__mark")!.getAttribute("style"), "top:25%");
  assert.match(nav.querySelector("li")!.innerHTML, /aria-label="30 entries"/);
  assert.match(nav.querySelectorAll("li").at(-1)!.innerHTML, /aria-label="1 entry"/);
});

test("subjects that hold different things get tabs as long as their names, no counts, and a stub where there is nothing", () => {
  const nav = render(h(ThumbIndex, { label: "Parts", subjects: [{ id: "a", label: "Governance evidence", short: "Evidence", count: 1, themes: [] }, { id: "b", label: "Bills", count: 0, themes: [] }] }));
  assert.deepEqual(nav.querySelectorAll("[data-segment]").map((segment) => segment.getAttribute("style")), ["--thumb-count:10", "--thumb-count:0"]);
  assert.deepEqual(nav.querySelectorAll(".thumb-index__name").map(({ textContent }) => textContent.trim()), ["Evidence", "Bills"]);
  assert.deepEqual(nav.querySelectorAll("li a").map(({ textContent }) => textContent.trim()), ["Governance evidence", "Bills"]);
  assert.equal(nav.querySelector(".thumb-index__count"), null);
  assert.equal(nav.querySelector(".thumb-index__key"), null);
});

test("a search puts a fact of that name first and looks past accents", () => {
  const place = (name: string, text = "", heading = false): FactPlace => ({ subject: "s", at: 0, name, text, heading });
  const places = [place("Exports", "electricity 2 billion kWh"), place("Hydroelectricity"), place("Electricity", "", true), place("Electricity access"), place("Official name", "República")];
  assert.deepEqual(findFacts(places, "electricity").map(({ name }) => name), ["Electricity access", "Electricity", "Hydroelectricity", "Exports"]);
  assert.deepEqual(findFacts(places, "republica").map(({ name }) => name), ["Official name"]);
  assert.deepEqual(findFacts(places, "e"), []);
});

test("no number on the page can be parted from a short unit", () => {
  const words = page.innerHTML.replace(/<[^>]+>/g, "|");
  assert.deepEqual([...words.matchAll(/\d (?:sq )?(?:km|m|nm|cm)\b/g)].map(([found]) => found), []);
  assert.match(words, /\d\u00a0km\b/);
});

test("under another publisher's total, the split by sex is the Factbook's and says so", () => {
  const record = (sourceId: string, factValueNumeric: number, factValue: string | null = null) =>
    ({ id: sourceId, jurisdictionId: "sample", factKey: "infant_mortality_per_1000", factGroup: "B", category: "demographics", sourceId, sourceUrl: null, references: [{ url: "https://www.worldbank.org/" }], factValue, factValueNumeric, factYear: 2024, asOf: "2024-01-01", dataVintageYear: null, retrievedAt: "2026-10-02T00:00:00Z", upstreamVintageLabel: null, status: "active", valueType: "measured", growthMethodology: null, methodologyVersion: "v0.3-beta" }) as unknown as FactRow;
  const rows = [record("world_bank", 5.1)];
  const output = { jurisdictionId: "sample", jurisdictionIso3: null, factKey: "infant_mortality_per_1000", isDisputed: false, ...resolveFromRows(rows, getFactKey("infant_mortality_per_1000")!, null) };
  const sections = { people_and_society: { "Infant mortality rate": { total: { text: "6.9 deaths/1,000 live births (2025 est.)" }, male: { text: "9.1 deaths/1,000 live births" }, female: { text: "6.8 deaths/1,000 live births" } } } };
  const text = render(h(Almanac, { place: "Uruguay", sections, facts: { infant_mortality_per_1000: output }, retrievedAt: "2026-01-23" })).textContent.replace(/\s+/g, " ");
  assert.match(text, /5\.1.*World Bank, 2024.*CIA World Factbook: 6\.9 deaths\/1,000 live births, 2025 est\.; by sex:.*Male ?9\.1.*Female ?6\.8/);
});
