import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { partyBrowserFacets, type BrowserParty } from "@/lib/db/queries-parties";
import { buildPartyBrowserModel } from "@/lib/parties/browser-model";
import { PartyExplorer } from "./PartyExplorer";
import { partyPositions } from "@/components/charts/distribution";
import { partiesWithRecord } from "@/lib/parties/positions";
import { bestCovered, countryFinding, PartyPositions } from "./PartyPositions";

const source = { id: "ipu_parline", retrievedAt: "2026-07-01T00:00:00.000Z", license: "CC-BY-NC-SA-4.0", url: "https://data.ipu.org/" };

function party(country: string, name: string, more: Partial<BrowserParty> & { placed?: [number, number, number] } = {}): BrowserParty {
  const { placed, ...rest } = more;
  return {
    id: `${country} ${name} ${more.chamber ?? "House"}`,
    partyId: `${country} ${name}`,
    partyName: name,
    color: null,
    seatCount: 10,
    seatShare: 0.1,
    coalitionStatus: "not_recorded",
    country: { name: country, slug: country.toLowerCase(), iso2: null, region: "Europe" },
    chamberId: more.chamber ?? "House",
    chamber: "House",
    chamberType: "lower",
    seatsSource: source,
    position: placed ? { economicLR: placed[0], economicLROrd: null, antiPlural: placed[1], populism: null, codedYear: placed[2], matchMethod: "exact", source: { ...source, id: "vparty" } } : null,
    ...rest,
  };
}
const modelOf = (parties: BrowserParty[]) => buildPartyBrowserModel({ parties, withheldChambers: [], facets: partyBrowserFacets(parties) });
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const positions = (parties: BrowserParty[]) => words(renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: {} as never }, createElement(PartyPositions, { parties }))));

test("a party in two chambers is one dot, sized by its share of the lower one", () => {
  const rows = [party("Aland", "Greens", { chamber: "Senate", chamberType: "upper", seatShare: 0.6, placed: [-1, 0.2, 2018] }), party("Aland", "Greens", { seatShare: 0.4, placed: [-1, 0.2, 2018] })];
  const placed = partiesWithRecord(rows).positions;
  assert.equal(placed.length, 1);
  assert.equal(placed[0].share, 40);
  // Two rows of one party must not read as one record shared by two parties.
  assert.match(positions(rows), /Greens Aland −1\.00 0\.20 2018 Yes/);
});

test("old and unplaced parties are left out with their reason, never given a dot", () => {
  const text = positions([party("Aland", "Greens", { placed: [-1, 0.2, 2018] }), party("Aland", "Old Guard", { placed: [2, 0.4, 1998] }), party("Aland", "Newcomers")]);
  assert.match(text, /Old Guard Aland 1998 No, last rated in 1998/);
  // A party without a record is in the table of seats, where it says so.
  assert.doesNotMatch(text, /Newcomers/);
});

test("the picture opens on the parliament the placed parties fill most", () => {
  const four = (country: string, share: number) => ["A", "B", "C", "D"].map((name, i) => party(country, name, { seatShare: share, placed: [i / 2, 0.1 * i, 2019] }));
  const { drawn } = partyPositions(partiesWithRecord([...four("Aland", 0.1), ...four("Borduria", 0.2), party("Cascadia", "Only", { seatShare: 0.95, placed: [0, 0.5, 2019] })]).positions);
  assert.equal(bestCovered(drawn), "borduria");
});

test("a share says that Civica worked it out, and no position gets a word of Civica's own", () => {
  const text = words(renderToStaticMarkup(createElement(PartyExplorer, { model: modelOf([party("Aland", "Greens", { placed: [-1.5, 0.2, 2018] }), party("Aland", "Newcomers", { seatsSource: null })]) })));
  assert.match(text, /Share of the chamber Civica calculation/);
  assert.match(text, /−1\.50 rated 2018/);
  assert.match(text, /Newcomers Aland , House 10 no source 10\.0% Not placed/);
  assert.match(text, /Newcomers .*?Not placed \. .*?Not placed .*?Unknown Unknown/);
  assert.doesNotMatch(text, /far-left|centre|far-right/i);
  assert.match(text, /“Unknown” in the others does not mean that a party is in opposition/);
});

test("the chart and the table agree on every party", () => {
  const rows = [
    party("Aland", "Social Democrats (SD)", { placed: [2.83, 0.58, 2018] }),
    party("Aland", "Democratic Party (SDS)", { placed: [2.83, 0.58, 2018] }),
    party("Aland", "Old Guard", { placed: [2, 0.4, 1998] }),
    party("Aland", "Greens", { placed: [-1.5, 0.2, 2018] }),
    party("Aland", "Others"),
  ];
  const table = words(renderToStaticMarkup(createElement(PartyExplorer, { model: modelOf(rows) })));
  assert.match(table, /Social Democrats \(SD\) Aland , House 10 10\.0% Not shown shares one rating with another party Not shown/);
  assert.match(table, /Old Guard Aland , House 10 10\.0% Not shown last rated in 1998 Not shown/);
  assert.match(table, /Others Aland , House, not one party 10 10\.0% Not one party Not one party/);
  assert.doesNotMatch(table, /2\.83|2\.00/);
  assert.match(table, /Showing 5 of 5 rows: 4 parties and 1 row of independents or others/);
  assert.match(positions(rows), /Greens Aland −1\.50 0\.20 2018 Yes/);
});

test("a tiny negative economic position never prints minus zero, and the region filter uses the five canonical regions", () => {
  const rows = [
    party("Chile", "Center", { country: { name: "Chile", slug: "chile", iso2: "CL", region: "South America" }, placed: [-0.004, 0.1, 2020] }),
    party("Canada", "North", { country: { name: "Canada", slug: "canada", iso2: "CA", region: "North America" }, placed: [0.5, 0.1, 2020] }),
  ];
  const html = renderToStaticMarkup(createElement(PartyExplorer, { model: modelOf(rows) }));
  const text = words(html);
  assert.doesNotMatch(text, /−0\.00/);
  assert.match(text, /\b0\.00 rated 2020/);
  assert.match(html, /<option[^>]*value="Americas"[^>]*>Americas<\/option>/);
  assert.doesNotMatch(html, /<option[^>]*value="South America"/);
  assert.doesNotMatch(html, /<option[^>]*value="North America"/);
});

test("parties rated alike on the economy are not set furthest left and right of each other", () => {
  const { drawn } = partyPositions(partiesWithRecord([party("Aland", "Greens", { placed: [1, 0.2, 2018] }), party("Aland", "Blues", { placed: [1, 0.7, 2019] })]).positions);
  assert.equal(countryFinding("Aland", drawn), "Aland: all 2 rated parties stand at 1.00 on the economy. Blues has the highest anti-pluralism, 0.70.");
});

test("the sentence over the picture names both ends of the chosen country", () => {
  const { drawn } = partyPositions(partiesWithRecord([party("Aland", "Greens", { placed: [-1.5, 0.2, 2018] }), party("Aland", "Blues", { placed: [2, 0.7, 2019] })]).positions);
  assert.equal(countryFinding("Aland", drawn), "Aland: of 2 rated parties, Greens stands furthest left on the economy, at −1.50, and Blues furthest right, at 2.00. Blues has the highest anti-pluralism, 0.70.");
});
