import "@/components/charts/ignore-css";
import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import type { HomeData } from "@/lib/home/load";
import { HomeSections } from "./HomeGrid";

const render = (element: ReactElement) => renderToStaticMarkup(h(AppRouterContext.Provider, { value: {} as never }, element));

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
        number: 58_915_656,
        display: "58,915,656",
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
        number: 59_342_867,
        display: "59,342,867",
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
        number: 60_924_851,
        display: "60,924,851",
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
      summary: "3 sources · 3.4% apart",
      finding: "The two figures printed for 2025 are 3.4% apart",
      spread: { kind: "apart", amount: "3.4%" },
      ticks: null,
      choice: { sentence: "The World Bank figure is shown by Civica's rule." },
      steps: [],
    },
  } as unknown as FactSourcePanel;
}

function fixtureData(): HomeData {
  const italy = { id: "ita", slug: "italy", iso3: "ITA", name: "Italy", regime: "liberal_democracy", income: "high" };
  const germany = { id: "deu", slug: "germany", iso3: "DEU", name: "Germany", regime: "liberal_democracy", income: "high" };
  const japan = { id: "jpn", slug: "japan", iso3: "JPN", name: "Japan", regime: "liberal_democracy", income: "high" };
  const brazil = { id: "bra", slug: "brazil", iso3: "BRA", name: "Brazil", regime: "electoral_democracy", income: "upper_middle" };
  const band = (slug: string, name: string) => ({
    slug,
    name,
    art: { kind: "seats" as const, blocs: [{ seats: 200, color: "var(--party-1)" }, { seats: 120, color: "var(--party-2)" }] },
    note: { words: "Bundestag: 630 seats, one dot each", source: "IPU Parline" },
    seatSource: { id: "ipu_parline", retrievedAt: "2026-07-02" },
  });

  return {
    states: [italy, germany, japan, brazil],
    layers: {
      regime: { sourceUrl: "https://www.v-dem.net/", lastSyncedAt: "2026-07-15", vintage: "2022", label: "V-Dem" } as unknown as HomeData["layers"]["regime"],
      income: { sourceUrl: null, lastSyncedAt: "2026-10-02", vintage: "2026", label: "World Bank" } as unknown as HomeData["layers"]["income"],
    },
    example: { country: italy, panel: fixturePanel() },
    lookupBand: band("japan", "Japan"),
    compareLines: {
      countries: [
        { slug: "brazil", name: "Brazil" },
        { slug: "south-korea", name: "South Korea" },
      ],
      years: [1980, 2024],
      values: {
        brazil: [
          { year: 1980, value: 0.21 },
          { year: 2000, value: 0.72 },
          { year: 2024, value: 0.69 },
        ],
        "south-korea": [
          { year: 1980, value: 0.14 },
          { year: 2000, value: 0.76 },
          { year: 2024, value: 0.78 },
        ],
      },
    },
    calendarPreview: {
      from: "2027-01",
      to: "2027-04",
      contests: [
        { id: "deu-2027-01-30", country: "Germany", contest: "Presidential election", branch: "executive", date: "2027-01-30", basis: "On record" },
        { id: "nga-2027-02-27", country: "Nigeria", contest: "Presidential election", branch: "executive", date: "2027-02-27", basis: "Expected" },
      ],
    },
    constitutionDots: {
      total: 3,
      dated: [
        { key: "germany", name: "Germany", value: 1949 },
        { key: "brazil", name: "Brazil", value: 1988 },
        { key: "japan", name: "Japan", value: 1947 },
      ],
    },
    rankingDots: {
      values: [
        { key: "japan", name: "Japan", value: 84.9 },
        { key: "germany", name: "Germany", value: 81.2 },
        { key: "brazil", name: "Brazil", value: 76.0 },
      ],
      populationCount: 4,
      sourceId: "world_bank",
      retrievedAt: "2026-10-01",
    },
    evidencePreview: {
      country: { slug: "brazil", name: "Brazil" },
      year: 2024,
      rows: [
        { id: "vdem:v2x_libdem", value: 0.692, interval: { low: 0.63, high: 0.75 } },
        { id: "worldbank_wgi:rl.est", value: -0.31, interval: { low: -0.52, high: -0.1 } },
        { id: "transparency_intl:score", value: 36, interval: { low: 33, high: 39 } },
      ],
    },
    anatomyMain: band("germany", "Germany"),
    anatomyOthers: [band("brazil", "Brazil"), band("japan", "Japan")],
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

test("homepage renders signature previews, country showcase, named disagreement headline, clean election headers, and updated voice", () => {
  const html = render(h(HomeSections, { data: fixtureData(), catalogCount: 253 }));

  // 1. Opening (no em dashes, no "open reference")
  assert.match(html, /How every country is governed/);
  assert.match(html, /Civica Atlas is a free, independent reference/);
  assert.match(html, /What the classes mean/);
  assert.doesNotMatch(html, /—/);
  assert.doesNotMatch(html, /\bopen reference\b/i);

  // 2. Seven live previews in the grid, including Elections calendar and World leaders
  assert.match(html, /country-band/);
  assert.match(html, /seat-poster/);
  assert.match(html, /Brazil and South Korea, 1980 to 2024/);
  assert.match(html, /world-months/);
  assert.match(html, /Latest changes in office/);
  assert.match(html, /Median enactment year is 1949/);
  assert.match(html, /Median life expectancy at birth is 81\.2 years/);
  assert.match(html, /Three publishers on Brazil/);
  assert.match(html, /info-note/);

  // 3. Country-page showcase without "Home / Countries" breadcrumb, plus three additional headers
  assert.match(html, /What is on a country page/);
  assert.match(html, /country-showcase__pages/);
  assert.match(html, /Among all states/);
  assert.match(html, /Open another country page/);
  assert.doesNotMatch(html, /aria-label="Breadcrumb".*Countries/);

  // 4. Disagreement example names country & fact clearly and defines reconciliation cleanly
  assert.match(html, /Two publishers’ figures for Italy’s population in 2025 are 3\.4% apart/);
  assert.match(html, /We call this reconciliation\./);

  // 5. Lower duplicate Elections & World leaders sections are gone
  assert.doesNotMatch(html, /id="home-elections"/);
  assert.doesNotMatch(html, /id="home-leaders"/);
  assert.doesNotMatch(html, /How sure is the date/);

  // 6. About & voice cleanup
  assert.match(html, /It covers 253 countries and territories\./);
  assert.doesNotMatch(html, /provenance-first/);
  assert.doesNotMatch(html, /source-native evidence/);
  assert.doesNotMatch(html, /Four classes, four countries/);
  assert.doesNotMatch(html, /Next votes/);
  assert.doesNotMatch(html, /New in office/);
});

test("homepage soft-falls back cleanly when optional previews are missing", () => {
  const empty: HomeData = {
    ...fixtureData(),
    example: null,
    lookupBand: null,
    compareLines: null,
    calendarPreview: null,
    constitutionDots: { total: 0, dated: [] },
    rankingDots: { values: [], populationCount: 0, sourceId: null, retrievedAt: null },
    evidencePreview: null,
    anatomyMain: null,
    anatomyOthers: [],
    newInOffice: [],
    votes: { dated: [], yearOnly: [], until: 2027 },
    recordPosts: [],
  };
  const html = render(h(HomeSections, { data: empty, catalogCount: null }));
  assert.match(html, /What you can look up/);
  assert.match(html, /What is on a country page/);
  assert.doesNotMatch(html, /It covers .* countries and territories/);
});
