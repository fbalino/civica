import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";

import {
  recordedCoalitionStatus,
  resolveChamberCompositions,
  seatShareBase,
  type CompositionPartyRow,
} from "./composition";

type Seats = Array<[name: string, seats: number, qid?: string]>;

function rows(
  bodyId: string,
  sourceId: string | null,
  seats: Seats,
): CompositionPartyRow[] {
  return seats.map(([partyName, seatCount, wikidataQid]) => ({
    bodyId,
    partyName,
    seatCount,
    sourceId,
    wikidataQid: wikidataQid ?? null,
  }));
}

function one(totalSeats: number | null, sourceId: string | null, seats: Seats) {
  return resolveChamberCompositions(
    [{ id: "body", jurisdictionId: "country", totalSeats }],
    rows("body", sourceId, seats),
  ).get("body")!;
}

function withheldCode(result: ReturnType<typeof one>) {
  return result.status === "withheld" ? result.code : result.status;
}

test("a composition that fits its chamber is reported exactly as stored", () => {
  const result = one(140, "ipu_parline", [
    ["Socialist Party", 83],
    ["Democratic Party", 50],
    ["Others", 7],
  ]);
  assert.equal(result.status, "reported");
  assert.deepEqual(
    result.parties.map((party) => party.seatCount),
    [83, 50, 7],
  );
});

test("accumulated historical members are withheld, never rescaled to fit", () => {
  // Austria's Federal Council: 7,701 stored party seats in a 60-seat chamber.
  const result = one(60, "wikidata", [
    ["Social Democratic Party of Austria", 1446],
    ["Austrian People's Party", 1071],
    ["Christian Social Party", 643],
    ["Nazi Party", 122],
  ]);
  assert.equal(result.status, "withheld");
  assert.deepEqual(result.parties, []);
  assert.equal(result.totalSeats, 60);
  assert.equal(
    result.status === "withheld" && result.reason,
    "The source lists past and present members together, so Civica does not show seats by party.",
  );
});

test("small overhang excesses stay reported; the tolerance is 5%", () => {
  // New Zealand 2023 (123 of 120) and Colombia's Senate (108 of 103).
  assert.equal(withheldCode(one(120, "ipu_parline", [["A", 73], ["B", 50]])), "reported");
  assert.equal(withheldCode(one(103, null, [["A", 58], ["B", 50]])), "reported");
  assert.equal(withheldCode(one(100, "ipu_parline", [["A", 105]])), "reported");
  assert.equal(
    withheldCode(one(100, "ipu_parline", [["A", 106]])),
    "exceeds_chamber_size",
  );
});

test("a size mismatch from an election source is not blamed on past members", () => {
  // Malta: 79 members elected in 2022, 65 seats recorded.
  const result = one(65, "ipu_parline", [["A", 44], ["B", 35]]);
  assert.equal(
    result.status === "withheld" && result.reason,
    "The source's party seats add up to 79, but this chamber is recorded with 65 seats, so Civica does not show seats by party.",
  );
});

test("a party that no longer exists proves the rows include past members", () => {
  // Tajikistan's upper house: 28 of 33 seats, 9 of them for the Soviet party.
  assert.equal(
    withheldCode(
      one(33, "wikidata", [
        ["People's Democratic Party of Tajikistan", 19],
        ["Communist Party of the Soviet Union", 9],
      ]),
    ),
    "past_members_included",
  );
  // A different party that merely reuses the name is identified by its item.
  assert.equal(
    withheldCode(
      one(10, "wikidata", [
        ["Communist Party of the Soviet Union", 9, "Q4229911"],
      ]),
    ),
    "reported",
  );
});

test("the same party listed twice in one chamber withholds the composition", () => {
  assert.equal(
    withheldCode(
      one(20, "wikidata", [["Ba'ath Party", 9], ["ba'ath  party", 9]]),
    ),
    "party_listed_twice",
  );
});

test("identical rows in both chambers are a parliament-wide count", () => {
  // Antigua and Barbuda: 17 members, attached to both the 17-seat Senate and
  // the 18-seat House.
  const seats: Seats = [["Labour Party", 10], ["United Progressive Party", 7]];
  const bodies = [
    { id: "senate", jurisdictionId: "ag", totalSeats: 17 },
    { id: "house", jurisdictionId: "ag", totalSeats: 18 },
    { id: "elsewhere", jurisdictionId: "xx", totalSeats: 17 },
  ];
  const resolved = resolveChamberCompositions(bodies, [
    ...rows("senate", "wikidata", seats),
    ...rows("house", "wikidata", [...seats].reverse()),
    ...rows("elsewhere", "wikidata", seats),
  ]);
  assert.equal(withheldCode(resolved.get("senate")!), "covers_whole_parliament");
  assert.equal(withheldCode(resolved.get("house")!), "covers_whole_parliament");
  assert.equal(resolved.get("elsewhere")!.status, "reported");
});

test("a sparse member list is withheld; a partial election result is not", () => {
  const sparse = one(176, "wikidata", [["People's Progressive Alliance", 1]]);
  assert.equal(
    sparse.status === "withheld" && sparse.reason,
    "The source names a party for only 1 of 176 members, so Civica does not show seats by party.",
  );
  assert.equal(
    withheldCode(one(100, "ipu_parline", [["A", 18], ["B", 15]])),
    "reported",
  );
});

test("a chamber with no rows is not recorded, and an unknown size uses the sum", () => {
  assert.equal(one(46, null, []).status, "not_recorded");
  assert.equal(one(null, "ipu_parline", [["A", 7], ["B", 5]]).totalSeats, 12);
});

test("shares never exceed 100% in a chamber with overhang seats", () => {
  assert.equal(seatShareBase(120, 123), 123);
  assert.equal(seatShareBase(99, 80), 99);
});

test("only a recorded governing role is a status; everything else is unknown", () => {
  assert.equal(recordedCoalitionStatus(true), "in_government");
  for (const unknown of [false, null, undefined]) {
    assert.equal(recordedCoalitionStatus(unknown), "not_recorded");
  }
});

test("party seats have one read path, so no surface can skip the rule", () => {
  const readers = globSync("src/**/*.{ts,tsx}")
    .filter((file) => !file.endsWith(".test.ts"))
    .filter((file) =>
      /(?:from|Join)\(\s*legislatureParties\b/.test(readFileSync(file, "utf8")),
    )
    .sort();
  assert.deepEqual(readers, [
    "src/lib/db/queries-chamber-composition.ts",
    // Reads party colours only, to colour officeholders.
    "src/lib/factbook/officeholders-sync.ts",
    // The writer compares incoming rows with stored ones.
    "src/lib/legislatures/composition-writer.ts",
  ]);
});
