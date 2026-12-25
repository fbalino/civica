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
    color: "var(--series-1)",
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
    seatCount: 2,
    seatShare: 0.666667,
    coalitionStatus: "in_government",
    country,
    chamber: "Senate",
    seatsSource,
    group: false,
    leftOut: undefined,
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
    totalSeats: 3,
    chambersWithGovernment: 1,
    partyRows: 2,
    groupRows: 0,
    placedParties: 1,
    chambersWithoutSource: 0,
  });
});

const coded = (id: string, partyName: string, chamberId: string, economicLR: number, codedYear: number, seats = 0.1) =>
  party({ id, partyId: id, partyName, chamberId, chamber: chamberId, seatShare: seats, position: { ...positioned.position!, economicLR, codedYear } });

test("a record matched to two parties of one chamber is shown for neither, and its values stay out of the page", () => {
  // As in Slovenia, where the centre-left Social Democrats carried the Slovenian Democratic Party's record.
  const model = modelOf([coded("sds", "Slovenian Democratic Party (SDS)", "assembly", 2.829, 2018), coded("sd", "Social Democrats (SD)", "assembly", 2.829, 2018)]);
  const rows = browserPartyRows(model);
  assert.deepEqual(rows.map(({ position, leftOut }) => [position, leftOut?.reason]), [[null, "shared_position"], [null, "shared_position"]]);
  assert.equal(model.facets.placedParties, 0);
  assert.doesNotMatch(JSON.stringify(model), /2\.829/);
});

test("a party with one name in each chamber keeps its record, and counts once", () => {
  const model = modelOf([coded("commons", "Labour Party", "commons", -2.474, 2019), coded("lords", "Labour", "lords", -2.474, 2019)]);
  assert.deepEqual(browserPartyRows(model).map(({ position }) => position?.economicLR), [-2.474, -2.474]);
  assert.equal(model.facets.placedParties, 1);
});

test("a position coded before 2010 is not shown as today's", () => {
  const [row] = browserPartyRows(modelOf([coded("bnp", "Bangladesh Nationalist Party (BNP)", "parliament", 1.5, 2008)]));
  assert.equal(row.position, null);
  assert.deepEqual(row.leftOut, { reason: "coded_too_early", codedYear: 2008 });
});

test("rows that name no party are counted apart, and a party's name never makes it one", () => {
  const names = ["Others", "Independents", "Elected members", "Appointed Members", "The Speaker", "Crossbench"];
  const parties = ["Independence Party (IP)", "Independent Ireland", "Alliance Party", "The Independents (stranka Nezavisni)", "Mayors and independents (STAN)", "Independent Senators Group"];
  const model = modelOf([...names, ...parties].map((partyName) => party({ id: partyName, partyName })));
  assert.deepEqual(browserPartyRows(model).filter(({ group }) => group).map(({ partyName }) => partyName), names);
  assert.equal(model.facets.partyRows, parties.length);
  assert.equal(model.facets.groupRows, names.length);
});
