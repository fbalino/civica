import assert from "node:assert/strict";
import test from "node:test";

import { ALMANAC_FACT_KEYS } from "@/lib/almanac/reconcile";
import { factTitle } from "./fact-format";
import { getFactKey } from "./fact-keys";
import { isPriceBasis, seriesBasis, SERIES_WITH_BASIS } from "./series-basis";
import { EUROSTAT_INDICATORS } from "./sync-eurostat";
import { IBGE_INDICATORS } from "./sync-ibge-br";
import { ILO_ILOSTAT_INDICATORS } from "./sync-ilo-ilostat";
import { IMF_WEO_INDICATORS } from "./sync-imf-weo";
import { INSEE_INDICATORS } from "./sync-insee-fr";
import { OECD_STAT_INDICATORS } from "./sync-oecd-stat";
import { ONS_INDICATORS } from "./sync-ons-uk";
import { STATCAN_INDICATORS } from "./sync-statcan-ca";
import { STATS_SA_INDICATORS } from "./sync-stats-sa";
import { UNDP_HDI_INDICATORS } from "./sync-undp-hdi";
import { US_CENSUS_INDICATORS } from "./sync-us-census";
import { WDI_INDICATORS } from "./sync-wdi";
import { WTO_STATS_INDICATORS } from "./sync-wto-stats";

/** Every series the adapters request: publisher, fact, the publisher's code. */
const REQUESTED: readonly (readonly [sourceId: string, factKey: string, code: string])[] = [
  ...WDI_INDICATORS.map((each) => ["world_bank", each.factKey, each.wbCode] as const),
  ...IMF_WEO_INDICATORS.map((each) => ["imf_weo", each.factKey, each.weoCode] as const),
  ...EUROSTAT_INDICATORS.map((each) => ["eurostat", each.factKey, each.dataset] as const),
  ...OECD_STAT_INDICATORS.map((each) => ["oecd_stat", each.factKey, each.dataflowId] as const),
  ...ILO_ILOSTAT_INDICATORS.map((each) => ["ilo_ilostat", each.factKey, each.iloCode] as const),
  ...US_CENSUS_INDICATORS.map((each) => ["us_census", each.factKey, each.variables[0]] as const),
  ...STATCAN_INDICATORS.map((each) => ["statcan_ca", each.factKey, String(each.vectorId)] as const),
  ...ONS_INDICATORS.map((each) => ["ons_uk", each.factKey, each.cdid] as const),
  ...INSEE_INDICATORS.map((each) => ["insee_fr", each.factKey, each.idbank] as const),
  ...IBGE_INDICATORS.map((each) => ["ibge_br", each.factKey, each.variableId] as const),
  ...STATS_SA_INDICATORS.map((each) => ["stats_sa", each.factKey, each.pCode] as const),
  ...UNDP_HDI_INDICATORS.map((each) => ["undp_hdi", each.factKey, each.undpCode] as const),
  ...WTO_STATS_INDICATORS.map((each) => ["wto_stats", each.factKey, each.wtoIndicatorCode] as const),
];

const countedDifferently = new Set([...SERIES_WITH_BASIS.keys()].map((key) => key.split(":")[0]));
const inMoney = (factKey: string) => /USD|\$/.test(getFactKey(factKey)?.unit ?? "") && !/_pct_/.test(factKey);

test("the words for what a figure counts belong to the series its adapter requests", () => {
  const wrong = REQUESTED.flatMap(([sourceId, factKey, code]) => {
    const entry = SERIES_WITH_BASIS.get(`${factKey}:${sourceId}`);
    if (!entry) return countedDifferently.has(factKey) || inMoney(factKey) ? [`${sourceId} ${code}: nobody has said what this ${factKey} counts`] : [];
    return entry.code === code ? [] : [`${sourceId} ${factKey}: the adapter asks for ${code}, the words are for ${entry.code}`];
  });
  assert.deepEqual(wrong, []);
});

test("a purchasing-power series says PPP in its title, and no other series does", () => {
  const ppp = (code: string) => /\.PP\.|^PPP|^gnipc$/.test(code);
  for (const [, factKey, code] of REQUESTED.filter(([, factKey]) => inMoney(factKey))) {
    assert.equal(/\bPPP\b/.test(factTitle(factKey)), ppp(code), `${code} is called "${factTitle(factKey)}"`);
  }
  assert.equal(factTitle("gdp_per_capita_usd"), "GDP per person (PPP)");
  assert.equal(seriesBasis("gdp_per_capita_usd", "world_bank"), "in current international dollars");
  // The Factbook's own series is in the prices of another year, so the two are never one scale.
  assert.equal(seriesBasis("gdp_per_capita_usd", "cia_factbook"), "in 2021 dollars");
});

test("the Factbook's real GDP is in the dollars its own page names", () => {
  const of = (page: string, factKey = "gdp_per_capita_usd") => seriesBasis(factKey, "cia_factbook", `https://www.cia.gov/the-world-factbook/countries/${page}/`);
  assert.deepEqual([of("uruguay"), of("south-sudan"), of("cuba", "gdp_ppp_usd_billions"), of("turkmenistan"), of("taiwan")], ["in 2021 dollars", "in 2015 dollars", "in 2015 dollars", "in 2017 dollars", "in current dollars"]);
  assert.match(of("taiwan", "gdp_ppp_usd_billions")!, /does not state/);
  // Only real GDP: what it exports is in current dollars everywhere.
  assert.equal(of("cuba", "exports_goods_services_usd"), "in current US dollars");
});

test("current and constant prices follow the World Bank's own endings", () => {
  for (const [sourceId, factKey, code] of REQUESTED) {
    const basis = seriesBasis(factKey, sourceId);
    if (sourceId !== "world_bank" || basis === null || !isPriceBasis(basis)) continue;
    assert.equal(/\.CD$/.test(code), /\bcurrent\b/.test(basis), code);
    assert.equal(/\.PP\./.test(code), /\binternational\b/.test(basis), code);
  }
});

test("every amount of money the Almanac reconciles says whose dollars", () => {
  assert.deepEqual(ALMANAC_FACT_KEYS.filter((factKey) => inMoney(factKey) && !/^budget_/.test(factKey) && !isPriceBasis(seriesBasis(factKey, "cia_factbook") ?? "")), []);
});

test("a publisher nobody has checked matches no other", () => {
  assert.equal(seriesBasis("inflation_rate", "wikidata"), "what it counts is not stated");
  assert.equal(seriesBasis("population_total", "wikidata"), null);
});
