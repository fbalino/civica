import assert from "node:assert/strict";
import test from "node:test";

import {
  partyBrowserFacets,
  type BrowserParty,
  type WithheldChamber,
} from "@/lib/db/queries-parties";
import { browserPartyRows, buildPartyBrowserModel } from "./browser-model";

const country = { name: "Chile", slug: "chile", iso2: "CL", region: "South America" };
const seatsSource = {
  id: "ipu_parline",
  retrievedAt: "2026-07-01T00:00:00.000Z",
  license: "CC-BY-NC-SA-4.0",
  url: "https://data.ipu.org/",
};

function party(overrides: Partial<BrowserParty>): BrowserParty {
  return {
    id: "a",
    partyId: "identity-a",
    partyName: "Party A",
    color: "var(--series-a)",
    seatCount: 1,
    seatShare: 1 / 3,
    coalitionStatus: "not_recorded",
    country,
    chamberId: "senate",
    chamber: "Senate",
    chamberType: "upper",
    position: null,
    seatsSource,
    ...overrides,
  };
}

const positioned = party({
  id: "b",
  partyName: "Party B",
  seatCount: 2,
  seatShare: 2 / 3,
  coalitionStatus: "in_government",
  position: {
    economicLR: -1.25,
    economicLROrd: 2,
    antiPlural: 0.4,
    populism: 0.1,
    codedYear: 2017,
    matchMethod: "exact",
    source: { ...seatsSource, id: "vparty" },
  },
});

const modelOf = (parties: BrowserParty[], withheldChambers: WithheldChamber[] = []) =>
  buildPartyBrowserModel({
    parties,
    withheldChambers,
    facets: partyBrowserFacets(parties),
  });

test("the normalized model restores every value the browser shows", () => {
  const unsourced = party({ id: "c", chamber: "Old chamber", seatsSource: null });
  const model = modelOf([party({}), positioned, unsourced]);
  assert.equal(model.countries.length, 1);
  assert.equal(model.chambers.length, 2);
  assert.equal(model.sources.length, 2);

  const rows = browserPartyRows(model);
  assert.deepEqual(rows[1], {
    id: "b",
    partyName: "Party B",
    color: "var(--series-a)",
    seatCount: 2,
    seatShare: 0.666667,
    coalitionStatus: "in_government",
    country,
    chamber: "Senate",
    seatsSource,
    position: {
      economicLR: -1.25,
      antiPlural: 0.4,
      codedYear: 2017,
      source: { ...seatsSource, id: "vparty" },
    },
  });
  // A chamber with no recorded source stays unsourced.
  assert.equal(rows[2].seatsSource, null);
  assert.equal(rows[2].position, null);
});

test("a withheld chamber is named with its reason and counted nowhere", () => {
  const withheld = {
    id: "w",
    country: { ...country, name: "Austria", slug: "austria" },
    chamber: "Federal Council",
    reason: "The source lists past and present members together.",
    sourceId: "wikidata",
  };
  const model = modelOf([party({}), positioned], [withheld]);
  assert.deepEqual(model.withheldChambers, [{ ...withheld, country: "Austria" }]);
  assert.deepEqual(model.countries.map(({ name }) => name), ["Chile"]);
  assert.deepEqual(model.facets, {
    chambers: 1,
    totalParties: 2,
    partiesWithPosition: 1,
    distinctPartiesWithPosition: 1,
    totalSeats: 3,
    seatsWithPosition: 2,
    chambersWithGovernment: 1,
  });
});
