import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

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

test("sizes are drawn only when every country has one, and the ratio is said to be Civica's", () => {
  const countries = [
    { place: place("japan", "Japan", "JPN"), jurisdiction: { ...nothing, areaSqKm: 377_915 }, facts: {} },
    { place: place("uruguay", "Uruguay", "URY"), jurisdiction: { ...nothing, areaSqKm: 176_215 }, facts: {} },
  ];
  const markup = renderToStaticMarkup(createElement(CompareOverview, { countries }));
  assert.match(markup, /Japan is 2\.1 times the size of Uruguay/);
  assert.match(markup, /Civica divided one published area by the other/);
  const without = renderToStaticMarkup(createElement(CompareOverview, { countries: [countries[0], { ...countries[1], jurisdiction: nothing }] }));
  assert.doesNotMatch(without, /times the size/);
  // The map knows Andorra by four corners, which is not its shape.
  const tiny = renderToStaticMarkup(createElement(CompareOverview, { countries: [countries[0], { ...countries[1], jurisdiction: { ...nothing, areaSqKm: 468 } }] }));
  assert.doesNotMatch(tiny, /times the size/);
  assert.match(tiny, />468 km²/);
});

test("the form of government keeps the CIA as its source, and an unnamed officeholder is not shown as a code", () => {
  const government = {
    bodies: [],
    offices: [{ id: "hos", officeType: "head_of_state" }, { id: "hog", officeType: "head_of_government" }],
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
  assert.deepEqual(rows.get("Head of state"), ["Ana Example since Mar 1, 2024"]);
  assert.deepEqual(rows.get("Head of government"), ["No value recorded"]);
  // Civica's reconstructed class is not shown.
  assert.doesNotMatch(markup, /Taxonomy|Regime type/);
});
