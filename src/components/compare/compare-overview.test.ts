import "@/lib/qa/testing/ignore-css";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CompareOverview } from "./CompareOverview";

test("GDP names its measure, reads compactly, and government type keeps its source", () => {
  const markup = renderToStaticMarkup(
    createElement(CompareOverview, {
      countries: [
        {
          jurisdiction: {
            slug: "germany",
            name: "Germany",
            iso2: "DE",
            population: null,
            gdpBillions: 5247,
            areaSqKm: null,
            languages: null,
            currency: null,
            capital: null,
            governmentType: null,
            governmentTypeDetail: "federal parliamentary republic",
            continent: "Europe",
          },
          govStructure: { bodies: [], offices: [], currentTerms: [] },
          seriesColor: "var(--series-a)",
        },
      ],
    }),
  );
  assert.match(markup, />GDP \(PPP\)</);
  assert.match(markup, />\$5\.2T</);
  assert.doesNotMatch(markup, /5247/);
  assert.match(markup, />Civica grouping</);
  const government = markup.slice(
    markup.indexOf("Federal Parliamentary Republic"),
    markup.indexOf("Taxonomy"),
  );
  assert.match(government, /CIA World Factbook/);
  assert.doesNotMatch(government, /No source record/);
});
