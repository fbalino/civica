import assert from "node:assert/strict";
import test from "node:test";

import {
  annotateLeaderDirectory,
  leadershipCapacityFromSourceLabel,
  leaderDirectoryCountSummary,
  leaderDirectoryEntries,
  leadersOnce,
  recentHalf,
  type LeaderDirectoryInput,
} from "./directory";

const input = (
  personId: string,
  officeType: "head_of_state" | "head_of_government",
  overrides: Partial<LeaderDirectoryInput> = {},
): LeaderDirectoryInput => ({
  termId: `${personId}-${officeType}`,
  personId,
  personName: personId,
  personWikidataQid: "Q100",
  officeId: officeType,
  officeName:
    officeType === "head_of_state" ? "President" : "Prime Minister",
  officeType,
  startDate: "2024-01-01",
  jurisdictionId: "j-1",
  jurisdictionName: "Example",
  jurisdictionSlug: "example",
  jurisdictionWikidataQid: "Q1",
  jurisdictionStatus: "sovereign_state",
  continent: "Europe",
  sourceId: "wikidata",
  sourceUrl: "https://www.wikidata.org/wiki/Q1",
  sourceLicense: "CC0",
  sourceRetrievedAt: "2026-07-01T00:00:00.000Z",
  sourceLastSyncAt: "2026-07-01T00:00:00.000Z",
  ...overrides,
});

test("capacity labels are derived only from explicit source wording", () => {
  assert.equal(
    leadershipCapacityFromSourceLabel("Acting President"),
    "acting",
  );
  assert.equal(
    leadershipCapacityFromSourceLabel("Interim Prime Minister"),
    "interim",
  );
  assert.equal(
    leadershipCapacityFromSourceLabel("Caretaker Prime Minister"),
    "caretaker",
  );
  assert.equal(
    leadershipCapacityFromSourceLabel("President"),
    "source_not_specified",
  );
});

test("co-leadership and dual office remain distinct states", () => {
  const rows = annotateLeaderDirectory([
    input("person-a", "head_of_state"),
    input("person-b", "head_of_state"),
    input("person-a", "head_of_government"),
  ]);
  assert.equal(rows[0].coLeadership, true);
  assert.equal(rows[1].coLeadership, true);
  assert.equal(rows[2].coLeadership, false);
  assert.equal(rows[0].dualOffice, true);
  assert.equal(rows[2].dualOffice, true);
  assert.equal(rows[1].dualOffice, false);
  assert.deepEqual(leaderDirectoryCountSummary(rows), {
    rows: 3,
    people: 2,
    jurisdictions: 1,
    ambiguousCapacity: 0,
    coLeadershipRows: 2,
    dualOfficeRows: 2,
  });
});

test("one person in both offices is one entry, head of state first, from the earlier start", () => {
  const entries = leaderDirectoryEntries(
    annotateLeaderDirectory([
      input("ada", "head_of_government", { startDate: "2018-06-24" }),
      input("ada", "head_of_state", { startDate: "2014-08-28" }),
      input("ben", "head_of_government", { startDate: null, jurisdictionId: "j-2" }),
    ]),
  );
  assert.deepEqual(entries.map(({ personId, since, offices }) => [personId, since, offices.map(({ type }) => type)]), [
    ["ada", "2014-08-28", ["head_of_state", "head_of_government"]],
    ["ben", undefined, ["head_of_government"]],
  ]);
});

test("one monarch of two countries is an entry for each", () => {
  const entries = leaderDirectoryEntries(annotateLeaderDirectory([input("rex", "head_of_state"), input("rex", "head_of_state", { termId: "t2", jurisdictionId: "j-2" })]));
  assert.equal(entries.length, 2);
});

test("the recent half is the latest year that at least half of the starts reach", () => {
  assert.deepEqual(recentHalf(["1973-09-15", "2020-01-01", "2022-05-01", "2022-07-01", "2025-01-01"]), { year: 2022, count: 3 });
  assert.deepEqual(recentHalf(["2024-01-01"]), { year: 2024, count: 1 });
  assert.equal(recentHalf([]), null);
});

test("a name in the leader's language is kept only where it differs", () => {
  const form = (value: string) => ({ value, languageTag: "ru", languageLabel: "Russian", nameRole: "native" });
  const [same] = leaderDirectoryEntries(annotateLeaderDirectory([input("ada", "head_of_state", { personNameForms: [form("ada")] })]));
  assert.equal(same.personNameForms, undefined);
  const [other] = leaderDirectoryEntries(annotateLeaderDirectory([input("ada", "head_of_state", { personNameForms: [form("Ада"), form("ada")] })]));
  assert.deepEqual(other.personNameForms, [{ value: "Ада", languageTag: "ru", languageLabel: "Russian" }]);
});

test("a monarch of many countries is one leader, from the earliest start", () => {
  const crown = ["Aland", "Borduria", "Cascadia"].map((name, i) => input("charles", "head_of_state", { jurisdictionId: name, jurisdictionName: name, jurisdictionSlug: name.toLowerCase(), startDate: `202${2 + i}-09-08` }));
  const prince = ["Dale", "Elba"].map((name) => input("prince", "head_of_state", { jurisdictionId: name, jurisdictionName: name, startDate: null }));
  const leaders = leadersOnce(leaderDirectoryEntries(annotateLeaderDirectory([...crown, ...prince])));
  assert.deepEqual(leaders.map(({ name, place, since }) => [name, place, since]), [["charles", "3 countries", "2022-09-08"], ["prince", "Dale and Elba", undefined]]);
});

test("somebody another source replaces is in the list with a mark, and not among the leaders by time in office", () => {
  const rows = annotateLeaderDirectory([input("ana", "head_of_state", { startDate: "2015-01-23" }), input("ana", "head_of_government", { startDate: "2010-01-23" }), input("tom", "head_of_government", { startDate: "2022-10-27", jurisdictionId: "j-2" })]);
  const entries = leaderDirectoryEntries(rows, undefined, ({ officeType }) => officeType === "head_of_government");
  assert.deepEqual(entries.map(({ personId, offices }) => [personId, offices.map(({ disputed }) => disputed)]), [["ana", [undefined, true]], ["tom", [true]]]);
  assert.deepEqual(leadersOnce(entries).map(({ name, since }) => [name, since]), [["ana", "2015-01-23"]]);
});

test("a first day of the Factbook's is marked as its own, and a council on record is nobody among the leaders", () => {
  const rows = annotateLeaderDirectory([input("ana", "head_of_government", { startDate: null }), input("council", "head_of_state", { personName: "Ardenian Federal Council", startDate: null, jurisdictionId: "j-2" })]);
  const entries = leaderDirectoryEntries(rows, ({ personId }) => (personId === "ana" ? { since: "2013-09-10", byFactbook: true } : { since: null, byFactbook: false }));
  assert.deepEqual(entries.map(({ since, offices }) => [since, offices[0].byFactbook]), [["2013-09-10", true], [undefined, undefined]]);
  assert.deepEqual(leadersOnce(entries).map(({ name }) => name), ["ana"]);
});
