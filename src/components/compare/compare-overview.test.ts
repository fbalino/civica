import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { getFactKey } from "@/lib/factbook/reconcile/fact-keys";
import { resolveFromRows } from "@/lib/factbook/reconcile/resolver";
import type { FactRow, ResolverOutput } from "@/lib/factbook/reconcile/types";
import { CompareGovernment, CompareOverview, type GovernmentStructure } from "./CompareOverview";

const place = (slug: string, name: string, iso3: string, color = "var(--series-1)") => ({ id: slug, slug, name, iso2: null, iso3, color });
const nothing = { population: null, gdpBillions: null, areaSqKm: null, languages: null, currency: null, capital: null, governmentType: null, governmentTypeDetail: null, continent: null };
/** Label of each row and the text of its cells. */
const rowsOf = (markup: string) =>
  new Map(
    [...markup.matchAll(/<tr data-row[^>]*>(.*?)<\/tr>/g)].map(([, row]) => {
      const [label, ...cells] = [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, cell]) => cell.replace(/<[^>]+>/g, "").trim());
      return [label, cells] as const;
    }),
  );

test("GDP names its measure and reads compactly, and a stored figure says it has no source record", () => {
  const rows = rowsOf(
    renderToStaticMarkup(
      createElement(CompareOverview, {
        countries: [
          { place: place("germany", "Germany", "DEU"), jurisdiction: { ...nothing, gdpBillions: 5247, continent: "Europe" }, facts: {} },
          { place: place("tamm", "Tamm", "TAM"), jurisdiction: nothing, facts: {} },
        ],
      }),
    ),
  );
  assert.deepEqual(rows.get("GDP (PPP)"), ["$5.2T No source record", "No value recorded"]);
  assert.deepEqual(rows.get("Continent"), ["Europe Civica grouping", "No value recorded"]);
  // A figure nobody has is not a row of gaps.
  assert.equal(rows.has("Population"), false);
});

/** One fact of one country, through the real resolver. */
function fact(factKey: string, sourceId: string, factValueNumeric: number, year: number, page = "sample"): Record<string, ResolverOutput> {
  const def = getFactKey(factKey)!;
  const row: FactRow = {
    id: `${page}-${sourceId}`, jurisdictionId: page, factKey, factGroup: def.group, category: def.category, sourceId,
    sourceUrl: `https://www.cia.gov/the-world-factbook/countries/${page}/`, wikidataQid: null, wikidataPid: null, wikidataRank: null,
    references: [{ url: "https://www.worldbank.org/" }], factValue: null, factValueNumeric, factUnit: null, factYear: year, valueJson: null,
    asOf: `${year}-01-01`, dataVintageYear: null, retrievedAt: "2026-10-02T00:00:00Z", upstreamVintageLabel: null, methodologyVersion: "v0.3-beta",
    status: "active", statusReason: null, sourceNote: null, valueType: "measured", growthMethodology: null,
  };
  return { [factKey]: { jurisdictionId: page, jurisdictionIso3: null, factKey, isDisputed: false, ...resolveFromRows([row], def, null) } };
}

test("GDP per person is the fact of the country's own page, with its dollars, and other dollars share no bar", () => {
  const france = { place: place("france", "France", "FRA"), jurisdiction: nothing, facts: fact("gdp_per_capita_usd", "world_bank", 61_250, 2025) };
  const germany = { place: place("germany", "Germany", "DEU"), jurisdiction: nothing, facts: fact("gdp_per_capita_usd", "world_bank", 72_500, 2025) };
  const cuba = { place: place("cuba", "Cuba", "CUB"), jurisdiction: nothing, facts: fact("gdp_per_capita_usd", "cia_factbook", 7_000, 2024, "cuba") };
  const draw = (...countries: Parameters<typeof CompareOverview>[0]["countries"]) => renderToStaticMarkup(createElement(CompareOverview, { countries }));
  const two = draw(france, germany);
  assert.match(rowsOf(two).get("GDP per person (PPP)")![0], /^\$61,250\s*2025, in current international dollars$/);
  const mixed = draw(france, cuba);
  assert.match(rowsOf(mixed).get("GDP per person (PPP)")![1], /2024, in 2015 dollars$/);
  const bars = (markup: string) => markup.match(/<tr data-row[^>]*>(?:(?!<\/tr>).)*GDP per person.*?<\/tr>/)![0].includes("chart-bar");
  assert.deepEqual([bars(two), bars(mixed)], [true, false]);
});

test("two outlines are compared, a place without one is named, and the ratio is said to be Civica's", () => {
  const japan = { place: place("japan", "Japan", "JPN"), jurisdiction: { ...nothing, areaSqKm: 377_915 }, facts: {} };
  const uruguay = { place: place("uruguay", "Uruguay", "URY"), jurisdiction: { ...nothing, areaSqKm: 176_215 }, facts: {} };
  const draw = (...countries: Parameters<typeof CompareOverview>[0]["countries"]) => renderToStaticMarkup(createElement(CompareOverview, { countries }));
  const markup = draw(japan, uruguay);
  assert.match(markup, /Japan is 2\.1 times the size of Uruguay/);
  assert.match(markup, /Civica divided one published area by the other/);
  // Greenland has no code on the map. It keeps its place in the figure, and the other two are still drawn.
  const greenland = { place: { ...place("greenland", "Greenland", ""), iso3: null }, jurisdiction: { ...nothing, areaSqKm: 2_166_086 }, facts: {} };
  const three = draw(japan, greenland, uruguay);
  assert.equal(three.match(/<svg class="chart-areas__outline"/g)?.length, 2);
  assert.match(three, /The map used here has no outline of it<\/span><span class="chart-areas__name">Greenland</);
  // One shape alone compares nothing: the page says why there is no figure.
  const without = draw(japan, { ...uruguay, jurisdiction: nothing });
  assert.doesNotMatch(without, /times the size/);
  assert.match(without, /Outlines are not drawn for these countries\. Uruguay: no area to draw\./);
});

test("a headline from published areas says so where an outline shows clearly less or more land than its figure", () => {
  const country = (slug: string, name: string, iso3: string, areaSqKm: number) => ({ place: place(slug, name, iso3), jurisdiction: { ...nothing, areaSqKm }, facts: {} });
  const draw = (...countries: Parameters<typeof CompareOverview>[0]["countries"]) => renderToStaticMarkup(createElement(CompareOverview, { countries }));
  const germany = country("germany", "Germany", "DEU", 357_022);
  const france = draw(germany, country("france", "France", "FRA", 643_801));
  assert.match(france, /France is 1\.8 times the size of Germany, counting distant parts that are not drawn/);
  assert.match(france, /The figure of France counts parts that lie far from the rest, about 14% of its land on this map\. Its outline leaves them out\./);
  const somalia = draw(germany, country("somalia", "Somalia", "SOM", 637_657));
  assert.match(somalia, /Somalia is 1\.8 times the size of Germany, by their published areas/);
  assert.match(somalia, /The outline of Somalia on this map shows about 7\d% of the published area/);
  const plain = draw(germany, country("uruguay", "Uruguay", "URY", 176_215));
  assert.match(plain, /Germany is 2 times the size of Uruguay(?!,)/);
  assert.doesNotMatch(plain, /published area,|leaves them out/);
});

test("an area rounded to nothing is under one square kilometer, never zero", () => {
  const vatican = { place: place("holy-see", "Holy See", "VAT"), jurisdiction: { ...nothing, areaSqKm: 0 }, facts: {} };
  const italy = { place: place("italy", "Italy", "ITA"), jurisdiction: { ...nothing, areaSqKm: 301_340 }, facts: {} };
  const markup = renderToStaticMarkup(createElement(CompareOverview, { countries: [vatican, italy] }));
  assert.match(rowsOf(markup).get("Area")![0], /^under 1 km²/);
  assert.doesNotMatch(markup, />0 km²/);
});

test("figures that cannot be read right now are never called absent or without a source", () => {
  const stored = { place: place("germany", "Germany", "DEU"), jurisdiction: { ...nothing, population: 83_000_000 }, facts: null };
  const bare = { place: place("tamm", "Tamm", "TAM"), jurisdiction: nothing, facts: null };
  const rows = rowsOf(renderToStaticMarkup(createElement(CompareOverview, { countries: [stored, bare] })));
  assert.deepEqual(rows.get("Population"), ["83.0M Source temporarily unavailable", "Temporarily unavailable"]);
  assert.deepEqual(rows.get("Life expectancy"), ["Temporarily unavailable", "Temporarily unavailable"]);
  const government = rowsOf(renderToStaticMarkup(createElement(CompareGovernment, { wikidataReadAt: null, countries: [{ ...stored, government: null }] })));
  assert.deepEqual(government.get("Head of state"), ["Temporarily unavailable"]);
});

test("the form of government keeps the CIA as its source, and an unnamed officeholder is not shown as a code", () => {
  const government = {
    bodies: [],
    offices: [{ id: "hos", name: "President of Germany", officeType: "head_of_state" }, { id: "hog", name: "Chancellor", officeType: "head_of_government" }],
    currentTerms: [
      { term: { officeId: "hos", startDate: "2024-03-01" }, person: { name: "Ana Example" } },
      { term: { officeId: "hog", startDate: null }, person: { name: "Q12345" } },
    ],
  } as unknown as GovernmentStructure;
  const markup = renderToStaticMarkup(
    createElement(CompareGovernment, {
      wikidataReadAt: null,
      countries: [{ place: place("germany", "Germany", "DEU"), jurisdiction: { governmentType: null, governmentTypeDetail: "federal parliamentary republic" }, government }],
    }),
  );
  const rows = rowsOf(markup);
  assert.deepEqual(rows.get("Form of government"), ["Federal parliamentary republic"]);
  assert.match(markup, /Source: CIA World Factbook/);
  assert.deepEqual(rows.get("Head of state"), ["Ana Example since March 1, 2024"]);
  assert.deepEqual(rows.get("Head of government"), ["No value recorded"]);
  // Civica's reconstructed class is not shown.
  assert.doesNotMatch(markup, /Taxonomy|Regime type/);
});
