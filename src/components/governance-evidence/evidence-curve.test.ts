import "@/components/charts/world/ignore-assets";

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { alike, evidenceAbsence, EVIDENCE_MEASURES, evidenceValue, heldInWords, reachInWords, type EvidenceValue } from "@/lib/governance-evidence/measures";
import { packUnnamed, packValues, unpackValue } from "@/lib/governance-evidence/packed";
import type { GovernanceEvidenceRow } from "@/lib/ci/governance-evidence";
import { EvidenceCurve } from "./EvidenceCurve";

const [democracy, , ruleOfLaw, rights] = EVIDENCE_MEASURES;
const at = (key: string, value: number, low?: number, high?: number): EvidenceValue => ({ key, name: key, value, ...(low === undefined || high === undefined ? null : { interval: { low, high } }) });
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/&#x27;/g, "'");

const row = (input: Partial<GovernanceEvidenceRow>) =>
  ({ sourceId: "worldbank_wgi", indicatorId: "rl.est", value: 1, valueStatus: "observed", missingReason: null, uncertaintyLower: 0.8, uncertaintyUpper: 1.2, sourceVintage: "2025", sourceUrl: "https://example.test/file", ...input }) as GovernanceEvidenceRow;
const draw = (props: Partial<Parameters<typeof EvidenceCurve>[0]>) =>
  words(renderToStaticMarkup(createElement(EvidenceCurve, { measure: ruleOfLaw, world: [], states: 194, year: 2024, retrievedAt: null, ...props })));

test("the pages show the measures of the evidence contract, in its order, on its scales", async () => {
  const { GOVERNANCE_EVIDENCE_INDICATORS } = await import("@/lib/ci/governance-evidence");
  assert.deepEqual(EVIDENCE_MEASURES.map(({ id }) => id), GOVERNANCE_EVIDENCE_INDICATORS.map(({ identity }) => identity));
});

test("a figure survives being packed for the page, with and without an interval", () => {
  const values = [at("a", 0.5, 0.4, 0.6), at("b", 0)];
  assert.deepEqual(packValues(values).map(unpackValue), values);
});

test("countries are alike when their published intervals meet, ends included", () => {
  const world = [at("here", 1, 0.8, 1.2), at("touching", 1.4, 1.2, 1.6), at("apart", 2, 1.8, 2.2), at("without", 1.1)];
  assert.equal(alike(world, "here"), 1);
  assert.equal(alike(world, "nowhere"), null);
});

test("without an interval only the same figure makes countries alike", () => {
  assert.equal(alike([at("a", 2), at("b", 2), at("c", 3)], "a"), 1);
});

test("half an interval is no interval, and no figure is no value", () => {
  const country = { slug: "uruguay", name: "Uruguay" };
  assert.deepEqual(evidenceValue(country, row({ uncertaintyUpper: null })), { key: "uruguay", name: "Uruguay", value: 1 });
  assert.equal(evidenceValue(country, row({ value: null })), null);
});

test("a country's figure says its interval, the publisher's scale, and who else it touches", () => {
  const text = draw({ country: { slug: "here", name: "Here" }, row: row({}), world: [at("here", 1, 0.8, 1.2), at("touching", 1.4, 1.2, 1.6), at("apart", 2, 1.8, 2.2)] });
  assert.match(text, /Rule of law: 1\.00/);
  assert.match(text, /from −2\.5, weaker, to 2\.5, stronger/);
  assert.match(text, /90% interval from 0\.80 to 1\.20\. The intervals of 1 other state meet it, by Civica’s count, so the order among them is uncertain\./);
});

test("a sum of two ratings is never passed off as the publisher's figure", () => {
  const text = draw({ measure: rights, country: { slug: "a", name: "A" }, row: row({ sourceId: "freedom_house", indicatorId: "pr_cl_total", value: 2, uncertaintyLower: null, uncertaintyUpper: null }), world: [at("a", 2), at("b", 2)] });
  assert.match(text, /Civica added the two ratings; Freedom House prints them apart\./);
  // Said beside the publisher's name as well, and 14 to 2, so that the freest stand on the right, as on the other measures.
  assert.match(text, /Civica calculation/);
  assert.match(text, /The scale runs from 14, least free, to 2, freest\./);
  assert.match(text, /Freedom House gives no interval for a country\. By Civica’s count 1 other state has the same figure\./);
});

test("a country the publisher leaves out keeps its panel and the reason", () => {
  const text = draw({ measure: democracy, country: { slug: "andorra", name: "Andorra" }, row: row({ sourceId: "vdem", indicatorId: "v2x_libdem", value: null, valueStatus: "missing", missingReason: "source_no_observation_for_jurisdiction_period" }), world: [at("a", 0.2, 0.1, 0.3)] });
  assert.match(text, /Liberal democracy: no figure for Andorra/);
  assert.match(text, /V-Dem publishes no figure for 2024\./);
  // A stored code never reaches a reader, and an unknown one claims no more than Civica knows.
  assert.doesNotMatch(text, /[a-z]+_[a-z]+/);
  assert.equal(evidenceAbsence(democracy, 2024, "outside_comparable_series"), "Civica holds no figure for 2024");
});

test("a country without the interval that others have is not called alike or unlike anyone", () => {
  const world = [at("a", 0.79), at("b", 0.8, 0.6, 1)];
  assert.equal(alike(world, "a"), null);
  const text = draw({ country: { slug: "a", name: "Andorra" }, row: row({ value: 0.79, uncertaintyLower: null, uncertaintyUpper: null }), world });
  assert.match(text, /The release has no interval for Andorra/);
  assert.doesNotMatch(text, /gives no interval for a country/);
});

test("a publisher that allows no list sends the browser its two ends by name and nobody else", () => {
  const world = [at("Brask", 5), at("Arvenia", 2), at("Tamm", 2), at("Vale", 9, 8, 10)];
  const packed = packUnnamed(world);
  assert.doesNotMatch(JSON.stringify(packed), /Brask|Tamm/);
  const text = draw({ measure: rights, named: false, world: packed.map(unpackValue), worldHref: "#countries" });
  assert.match(text, /Arvenia and 1 more 2/);
  assert.match(text, /Vale 9/);
  assert.match(text, /from 9 to 2/);
  assert.ok(text.indexOf("Vale 9") < text.indexOf("Arvenia and 1 more 2"), "the freest are at the right-hand end");
  assert.match(text, /4 of 194 sovereign states have a value/);
  assert.doesNotMatch(text, /not named/);
});

test("titles count the publishers and figures that are there", () => {
  const rows = [row({ value: null, sourceId: "vdem" }), row({}), row({ indicatorId: "va.est" }), row({ sourceId: "freedom_house" }), row({ value: null, sourceId: "transparency_intl" })];
  assert.deepEqual(heldInWords("Andorra", 2024, rows), { title: "Andorra, measured by two publishers", figures: "Three of five figures for 2024, each on its publisher’s own scale, with the interval the publisher gives." });
  assert.match(heldInWords("Vale", 2024, rows.slice(0, 1)).title, /without published figures/);
  assert.equal(reachInWords({ "vdem:v2x_libdem": [at("a", 1)], "worldbank_wgi:rl.est": [at("a", 1), at("b", 1)] }, 3), "Two publishers measure how countries are governed. A measure covers 1 to 2 of 3 sovereign states.");
  assert.equal(reachInWords({}, 194), null);
});
