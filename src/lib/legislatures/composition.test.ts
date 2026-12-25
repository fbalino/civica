import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";

import {
  NO_PUBLISHER,
  recordedCoalitionStatus,
  resolveChamberCompositions,
  seatShareBase,
  voteDayOf,
  type ChamberContext,
  type CompositionPartyRow,
} from "./composition";

type Seats = Array<[name: string, seats: number, qid?: string]>;

function rows(
  bodyId: string,
  sourceId: string | null,
  seats: Seats,
  sourceUrl: string | null = null,
): CompositionPartyRow[] {
  return seats.map(([partyName, seatCount, wikidataQid]) => ({
    bodyId,
    partyName,
    seatCount,
    sourceId,
    sourceUrl,
    wikidataQid: wikidataQid ?? null,
  }));
}

const CONTEXT: ChamberContext<CompositionPartyRow> = { renewal: "whole", appointed: false, vacant: null, held: [], due: [], result: null };

/** One chamber, with rows from an election on the given day and what the other records say of it. */
function voted(totalSeats: number, day: string | null, seats: Seats, context: Partial<ChamberContext<CompositionPartyRow>>) {
  return resolveChamberCompositions(
    [{ id: "body", jurisdictionId: "country", totalSeats }],
    rows("body", "ipu_parline", seats, day && `https://example.test/elections/XX-UC01-E${day}`),
    new Map([["body", { ...CONTEXT, ...context }]]),
  ).get("body")!;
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
  assert.equal(withheldCode(one(103, "ipu_parline", [["A", 58], ["B", 50]])), "reported");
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

test("a sparse member list is withheld", () => {
  const sparse = one(176, "wikidata", [["People's Progressive Alliance", 1]]);
  assert.equal(
    sparse.status === "withheld" && sparse.reason,
    "The source names a party for only 1 of 176 members, so Civica does not show seats by party.",
  );
});

test("seats by party that nobody has signed are withheld, whatever they add up to, and never give the size of the chamber", () => {
  const unsigned = one(3000, null, [["Party A", 2090], ["Party B", 887]]);
  assert.deepEqual([unsigned.status, unsigned.parties, unsigned.totalSeats, unsigned.sourceRow], ["withheld", [], 3000, null]);
  assert.equal(unsigned.status === "withheld" && unsigned.reason, NO_PUBLISHER);
  assert.equal(one(null, null, [["Party A", 5]]).totalSeats, 0);
});

test("the seats of one partial vote are what parties won in it, with its date, and no composition", () => {
  // An invented chamber of 248, half of it renewed at a time.
  const half = voted(248, "20250720", [["A", 39], ["B", 22], ["Others", 64]], { renewal: "part" });
  assert.equal(withheldCode(half), "partial_renewal");
  assert.deepEqual(half.parties, []);
  assert.deepEqual([half.last?.covers, half.last?.votedOn, half.last?.seats, half.last?.parties.length], ["part", "2025-07-20", 125, 3]);
  assert.equal(
    half.status === "withheld" && half.reason,
    "This chamber is elected in parts. The source gives the 125 of its 248 seats that were voted on in July 2025, and who holds the others is not on record, so Civica does not show them as the seats held today.",
  );
  // The same rows of a chamber elected whole leave the rest of the seats without a party.
  assert.equal(voted(80, "20240715", [["A", 37], ["B", 16]], {}).status, "reported");
  // Where the source gives the whole chamber after a partial vote, that is its composition.
  assert.equal(voted(24, "20250512", [["A", 14], ["B", 10]], { renewal: "part" }).status, "reported");
});

test("a small result without a date, or without a word on what was voted on, is withheld", () => {
  for (const small of [one(100, "ipu_parline", [["A", 18], ["B", 15]]), voted(100, null, [["A", 33]], { renewal: "part" })]) {
    assert.equal(withheldCode(small), "partial_result_undated");
    assert.equal(small.last, null);
  }
});

test("a result that a later vote has overtaken is past, and a runoff is no later vote", () => {
  const since = (context: Partial<ChamberContext<CompositionPartyRow>>) => voted(100, "20210621", [["A", 60], ["B", 40]], context);
  assert.equal(since({ held: ["2021-06-21", "2021-07-05"], due: ["2020-06"] }).status, "reported");
  const again = since({ held: ["2021-06-21", "2026-06-01"] });
  assert.deepEqual([withheldCode(again), again.last?.covers, again.last?.newer], ["newer_vote", "whole", { date: "2026-06-01", held: true }]);
  const due = since({ due: ["2026-08"] });
  assert.deepEqual([withheldCode(due), due.last?.newer], ["newer_vote", { date: "2026-08", held: false }]);
  assert.match(due.status === "withheld" ? due.reason : "", /A newer vote was due in August 2026, and that result is not on record/);
  // A chamber renewed in parts, given whole after such a vote.
  assert.equal(voted(30, "20161120", [["A", 9], ["B", 19]], { renewal: "part", due: ["2026-08"] }).last?.covers, "after");
});

test("a chamber without a composition keeps the last stored result, unless it cannot be its own", () => {
  const stored = (seats: number) => resolveChamberCompositions([{ id: "body", jurisdictionId: "country", totalSeats: 513 }], [], new Map([["body", { ...CONTEXT, result: { votedOn: "2022-10-02", parties: rows("body", "ipu_parline", [["A", 99], ["B", seats - 99]]) } }]])).get("body")!;
  assert.deepEqual([stored(513).status, stored(513).last?.votedOn, stored(513).last?.newer], ["not_recorded", "2022-10-02", null]);
  assert.equal(stored(600).last, null);
});

test("the day of a vote is read from an IPU Parline address and from nothing else", () => {
  assert.equal(voteDayOf({ sourceId: "ipu_parline", sourceUrl: "https://example.test/elections/XX-LC01-E20260208" }), "2026-02-08");
  assert.equal(voteDayOf({ sourceId: "ipu_parline", sourceUrl: null }), null);
  assert.equal(voteDayOf({ sourceId: "wikidata", sourceUrl: "https://example.test/x-E20260208" }), null);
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
