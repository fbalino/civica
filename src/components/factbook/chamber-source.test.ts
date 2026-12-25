import "@/lib/qa/testing/ignore-css";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CompareChambers } from "@/components/compare/CompareChambers";
import type { ChamberPartyRow } from "@/lib/db/queries-chamber-composition";
import { publicChamberComposition, toLegislatureChamber } from "@/lib/legislatures/chamber-view";
import { resolveChamberCompositions } from "@/lib/legislatures/composition";
import { ChamberSource, chamberSourceLabel } from "./ChamberSource";

function partyRow(
  bodyId: string,
  partyName: string,
  seatCount: number,
  sourceId: string | null,
): ChamberPartyRow {
  return {
    id: `${bodyId}-${partyName}`,
    bodyId,
    partyId: partyName,
    partyName,
    partyColor: null,
    seatCount,
    isRulingCoalition: null,
    wikidataQid: null,
    countryIso2: "AT",
    sourceId,
    sourceUrl: sourceId ? `https://example.test/${sourceId}` : null,
    sourceLicense: null,
    sourceRetrievedAt: sourceId ? new Date("2026-07-05T00:00:00Z") : null,
  };
}

// Austria: the National Council comes from IPU Parline, the Federal Council's
// 7,701 past and present members from Wikidata.
const bodies = [
  { id: "nr", jurisdictionId: "at", name: "National Council", chamberType: "lower", totalSeats: 183 },
  { id: "br", jurisdictionId: "at", name: "Federal Council", chamberType: "upper", totalSeats: 60 },
  // Germany's Bundesrat: rows with no recorded source.
  { id: "bundesrat", jurisdictionId: "de", name: "Bundesrat", chamberType: "upper", totalSeats: 69 },
  { id: "empty", jurisdictionId: "xx", name: "Assembly", chamberType: "lower", totalSeats: 40 },
];
const compositions = resolveChamberCompositions(bodies, [
  partyRow("nr", "FPÖ", 57, "ipu_parline"),
  partyRow("nr", "ÖVP", 51, "ipu_parline"),
  partyRow("br", "SPÖ", 1446, "wikidata"),
  partyRow("bundesrat", "CDU", 40, null),
]);
const chamber = (id: string) => {
  const body = bodies.find((b) => b.id === id)!;
  return toLegislatureChamber(body, compositions.get(id), "lower");
};
const text = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const sourceLine = (id: string, named = false) =>
  text(renderToStaticMarkup(createElement(ChamberSource, { chamber: chamber(id), named })));

test("each chamber names its own publisher, never a neighbour's", () => {
  assert.match(sourceLine("nr"), /Party seats: IPU Parline$/);
  assert.match(sourceLine("br"), /Party rows left out: Wikidata$/);
  assert.doesNotMatch(sourceLine("br"), /IPU/);
  assert.equal(sourceLine("bundesrat"), "Party seats: source not recorded");
  assert.equal(sourceLine("empty"), "No party seats are recorded for this chamber.");
  // Several chambers in one list: the line starts with the chamber it is about.
  assert.match(sourceLine("br", true), /Federal Council, party rows left out: Wikidata$/);
  assert.equal(sourceLine("empty", true), "Assembly: no party seats are recorded.");
});

test("the data disclosure states one source per chamber", () => {
  assert.deepEqual(["nr", "br", "bundesrat", "empty"].map((id) => chamberSourceLabel(chamber(id))), [
    "National Council party seats: IPU Parline",
    "Federal Council party seats: Wikidata (not shown)",
    "Bundesrat party seats: source not recorded",
    "Assembly: no party seats recorded",
  ]);
});

test("the API names the source of a withheld composition", () => {
  const { partyComposition, parties } = publicChamberComposition(compositions.get("br"));
  assert.equal(partyComposition.status, "withheld");
  assert.equal(partyComposition.sourceId, "wikidata");
  assert.deepEqual(parties, []);
  assert.equal(publicChamberComposition(compositions.get("bundesrat")).partyComposition.sourceId, null);
});

test("Compare credits both chambers of a two-source legislature", () => {
  const markup = text(
    renderToStaticMarkup(
      createElement(CompareChambers, {
        countries: [
          {
            jurisdiction: { slug: "austria", name: "Austria", iso2: "AT" },
            seriesColor: "var(--series-1)",
            chambers: ["nr", "br"].map((id) => ({
              body: bodies.find((b) => b.id === id)!,
              composition: compositions.get(id),
            })),
          },
        ] as unknown as Parameters<typeof CompareChambers>[0]["countries"],
      }),
    ),
  );
  assert.match(markup, /Party seats: IPU Parline/);
  assert.match(markup, /past and present members together.*Party rows left out: Wikidata/);
});
