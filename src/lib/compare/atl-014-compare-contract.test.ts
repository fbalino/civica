import "@/components/charts/ignore-css";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CompareIndicatorHistory } from "@/components/compare/CompareIndicatorHistory";
import { parseQueryContract } from "@/lib/api/request-contract";

const root = process.cwd();

function source(path: string) {
  return readFileSync(`${root}/${path}`, "utf8");
}

test("ATL-014 Compare has no score row or winner-style numeric treatment", () => {
  const page = source("src/app/compare/page.tsx");
  const overview = source("src/components/compare/CompareOverview.tsx");

  assert.doesNotMatch(page, /CompareCivicaIndex/);
  assert.doesNotMatch(overview, /Democracy Index/);
  assert.doesNotMatch(overview, /democracyIndex/);
  assert.doesNotMatch(overview, /maxIdx|numericValues/);
  assert.match(overview, /No source/);
  assert.match(overview, /No data/);
});

test("ATL-014 history exports select one publisher series explicitly", () => {
  const route = source("src/app/api/countries/[slug]/indicator-history/route.ts");
  const series = (sourceId: string, indicator: string) => ({ sourceId, indicator, firstYear: 2000, values: [0.1, 0.2], releases: ["Release 5"] });
  const markup = renderToStaticMarkup(
    createElement(CompareIndicatorHistory, {
      countries: ["france", "japan"].map((slug) => ({
        place: { id: slug, slug, name: slug, iso2: null, iso3: null, color: "var(--series-1)" },
        series: [series("worldbank_wgi", "rl.est"), series("vdem", "v2x_libdem")] as never,
      })),
      downloadableSourceIds: ["worldbank_wgi"],
      sourceFreshness: {},
    }),
  ).replaceAll("&amp;", "&");
  const files = [...markup.matchAll(/href="(\/api\/countries\/[^"]+)"/g)].map(([, href]) => href);
  // JSON and CSV for each country, only from the source that allows a copy.
  assert.deepEqual(files, ["france", "japan"].flatMap((slug) => ["json", "csv"].map((format) => `/api/countries/${slug}/indicator-history?format=${format}&indicator=rl.est&source=worldbank_wgi`)));
  assert.match(markup, /Edition/);
  assert.match(markup, /Release 5/);
  assert.match(markup, /publisher’s terms do not yet allow it/);
  assert.match(route, /getIndicatorHistoryForJurisdiction\([\s\S]*?indicator,[\s\S]*?sourceId:\s*source/);
  const indicatorQueries = source("src/lib/db/queries-indicators.ts");
  assert.match(indicatorQueries, /eq\(indicatorHistory\.sourceId,\s*filters\.sourceId\)/);
  assert.match(indicatorQueries, /eq\(indicatorHistory\.indicator,\s*filters\.indicator\)/);

  assert.deepEqual(
    parseQueryContract(
      new Request(
        "https://civicaatlas.org/api/countries/france/indicator-history?format=csv&indicator=rl.est&source=worldbank_wgi",
      ),
      "indicator-history-query/v1",
    ),
    {
      ok: true,
      data: {
        format: "csv",
        indicator: "rl.est",
        source: "worldbank_wgi",
      },
    },
  );
});

test("ATL-014 chamber comparison retains composition-run provenance", () => {
  const query = source("src/lib/db/queries-chamber-composition.ts");
  const chambers = source("src/components/compare/CompareChambers.tsx");

  assert.match(query, /partyCompositionRuns/);
  assert.match(query, /sourceRetrievedAt/);
  // The rendered statement is covered in factbook/chamber-source.test.ts.
  assert.match(chambers, /<ChamberSource chamber=\{lowerChamber\}/);
  assert.match(chambers, /<ChamberSource chamber=\{upperChamber\}/);
});
