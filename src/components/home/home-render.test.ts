import "@/components/charts/ignore-css";
import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const render = (element: ReactElement) => renderToStaticMarkup(h(AppRouterContext.Provider, { value: {} as never }, element));

import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import type { HomeData } from "@/lib/home/load";
import { HomeSections } from "./HomeGrid";

function fixturePanel(): FactSourcePanel {
  return {
    factKey: "population_total",
    canonicalRetrievedAt: "2026-10-01",
    rows: [
      {
        id: "wb",
        sourceId: "world_bank",
        publisher: "World Bank",
        when: "2025",
        year: 2025,
        numeric: 212_812_405,
        display: "212,812,405",
        role: "shown",
        isProjected: false,
        projection: null,
        relationship: "independent",
        independentEligible: true,
        producingFamily: "world_bank",
        edition: "World Bank 2025",
        pageUrl: "https://data.worldbank.org/",
        remark: null,
      },
      {
        id: "un",
        sourceId: "un_data",
        publisher: "United Nations",
        when: "2025",
        year: 2025,
        numeric: 211_998_573,
        display: "211,998,573",
        role: "measurement",
        isProjected: false,
        projection: null,
        relationship: "independent_series",
        independentEligible: true,
        producingFamily: "un",
        edition: "UN WPP 2024",
        pageUrl: "https://population.un.org/",
        remark: "United Nations Population Division",
      },
      {
        id: "cia",
        sourceId: "cia_factbook",
        publisher: "CIA World Factbook",
        when: "2025",
        year: 2025,
        numeric: 216_422_446,
        display: "216,422,446",
        role: "measurement",
        isProjected: false,
        projection: null,
        relationship: "independent",
        independentEligible: true,
        producingFamily: "cia",
        edition: "Archived edition of January 2026",
        pageUrl: null,
        remark: null,
      },
    ],
    comparison: {
      title: "Population",
      unit: null,
      sources: 3,
      forecasts: 0,
      differs: true,
      summary: "3 sources · 2.1% apart",
      finding: "The three figures printed for 2025 are 2.1% apart",
      spread: { kind: "apart", amount: "2.1%" },
      ticks: null,
      choice: { sentence: "The World Bank figure is shown by Civica's rule." },
      steps: [],
    },
  } as unknown as FactSourcePanel;
}

function fixtureData(): HomeData {
  const brazil = { id: "bra", slug: "brazil", iso3: "BRA", name: "Brazil", regime: "electoral_democracy", income: "upper_middle" };
  const germany = { id: "deu", slug: "germany", iso3: "DEU", name: "Germany", regime: "liberal_democracy", income: "high" };
  const japan = { id: "jpn", slug: "japan", iso3: "JPN", name: "Japan", regime: "liberal_democracy", income: "high" };
  return {
    states: [brazil, germany, japan],
    regions: [
      { region: "Africa", count: 54 },
      { region: "Asia", count: 48 },
      { region: "Europe", count: 44 },
    ],
    layers: {
      regime: { sourceUrl: "https://www.v-dem.net/", lastSyncedAt: "2026-07-15", vintage: "2022", label: "V-Dem" } as unknown as HomeData["layers"]["regime"],
      income: { sourceUrl: null, lastSyncedAt: "2026-10-02", vintage: "2026", label: "World Bank" } as unknown as HomeData["layers"]["income"],
    },
    example: { country: brazil, panel: fixturePanel() },
    compareSample: [
      { slug: "brazil", name: "Brazil", value: 212_812_405, display: "212,812,405", year: 2025, sourceId: "world_bank", publisher: "World Bank", retrievedAt: "2026-10-01" },
      { slug: "germany", name: "Germany", value: 84_000_000, display: "84,000,000", year: 2025, sourceId: "world_bank", publisher: "World Bank", retrievedAt: "2026-10-01" },
    ],
    conditionsSample: [
      { slug: "japan", name: "Japan", value: 84.5, display: "84.5 years", year: 2024, sourceId: "world_bank", publisher: "World Bank", retrievedAt: "2026-10-01" },
      { slug: "brazil", name: "Brazil", value: 75.8, display: "75.8 years", year: 2024, sourceId: "world_bank", publisher: "World Bank", retrievedAt: "2026-10-01" },
    ],
    constitutions: { modern: 108, postwar: 60, earlier: 18, dated: 186, total: 186 },
    specimenChamber: {
      country: { slug: "germany", name: "Germany" },
      reading: {
        id: "deu-bundestag",
        name: "Bundestag",
        total: 630,
        parties: [
          { id: "cdu", name: "CDU/CSU", seats: 208 },
          { id: "spd", name: "SPD", seats: 120 },
        ],
      },
      source: { id: "ipu_parline", retrievedAt: "2026-07-02" },
    },
    newInOffice: [
      { id: "bra-1", name: "Ana Example", office: "Head of state", country: { id: "bra", name: "Brazil", slug: "brazil" }, start: "2026-11-10", regime: "electoral_democracy" },
    ],
    leadersReadAt: "2026-12-08",
    votes: {
      dated: [
        {
          id: "v1",
          when: "January 30, 2027",
          year: 2027,
          country: germany,
          votes: "Presidential election (indirect)",
          certainty: "On record",
          unconfirmed: false,
          sources: ["wikidata"],
          recordUrl: null,
        } as unknown as HomeData["votes"]["dated"][number],
      ],
      yearOnly: [],
      until: 2027,
    },
    wikidataElectionsReadAt: "2026-07-05",
    termsReadAt: "2026-07-02",
    recordPosts: [
      { slug: "welcome-to-civica", title: "Welcome to Civica", date: "2026-10-01" },
    ],
  };
}

test("homepage renders plain section names, opening definition, six lookup visuals, country anatomy, labelled example, and omits retired sections", () => {
  const html = render(h(HomeSections, { data: fixtureData(), catalogCount: 253 }));

  // 1. Opening
  assert.match(html, /How every country is governed/);
  assert.match(html, /A free, independent reference on who holds power/);
  assert.match(html, /What the classes mean/);

  // 2. Six lookup groups with real chart-kit visuals
  for (const heading of [
    "What you can look up",
    "Look up a country",
    "Compare countries",
    "Elections and leaders",
    "Constitutions",
    "Rankings and living conditions",
    "Check the evidence",
  ]) {
    assert.ok(html.includes(heading), `missing heading: ${heading}`);
  }
  assert.match(html, /amount-bars/);
  assert.match(html, /parts-bar/);
  assert.match(html, /source-inline/);

  // 3. Country page anatomy with live legislature strip
  assert.match(html, /What is on a country page/);
  assert.match(html, /Among all states/);
  assert.match(html, /seat-strip/);

  // 4. Labelled example under plain idea heading
  assert.match(html, /Where the facts come from/);
  assert.match(html, /Example:.*Brazil.*population/);
  assert.match(html, /life expectancy at birth, years/);
  assert.match(html, /Sources and calculations/);

  // 5 & 6. Plain section titles and colophon
  assert.match(html, />Elections<\/h2>/);
  assert.match(html, />World leaders<\/h2>/);
  assert.match(html, />About Civica<\/h2>/);
  assert.match(html, /It covers 253 countries and territories\./);
  assert.match(html, /Welcome to Civica/);

  // Retired sections are gone
  assert.doesNotMatch(html, /Four classes, four countries/);
  assert.doesNotMatch(html, /Next votes/);
  assert.doesNotMatch(html, /New in office/);
  assert.doesNotMatch(html, /heads of government took office/);
});

test("homepage soft-falls back cleanly when optional data samples are missing", () => {
  const empty: HomeData = {
    ...fixtureData(),
    regions: [],
    example: null,
    compareSample: [],
    conditionsSample: [],
    constitutions: { modern: 0, postwar: 0, earlier: 0, dated: 0, total: 0 },
    specimenChamber: null,
    newInOffice: [],
    votes: { dated: [], yearOnly: [], until: 2027 },
    recordPosts: [],
  };
  const html = render(h(HomeSections, { data: empty, catalogCount: null }));
  assert.match(html, /What you can look up/);
  assert.match(html, /What is on a country page/);
  assert.doesNotMatch(html, /It covers .* countries and territories/);
});
