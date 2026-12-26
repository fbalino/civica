import assert from "node:assert/strict";
import test from "node:test";

import { ciaNames, startInPost, topPosts, underGivenNames } from "@/lib/country/top-posts";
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

/** A row as the rule of the two posts takes it. */
const leader = (row: LeaderDirectoryInput) => ({ ...row, partyName: null, endDate: null, isCurrent: true });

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

test("in each country the head of state is listed first, whatever order the records come in", () => {
  const borduria = { jurisdictionId: "j-2", jurisdictionName: "Borduria", jurisdictionSlug: "borduria" };
  const entries = leaderDirectoryEntries(annotateLeaderDirectory([
    input("zed", "head_of_government", borduria),
    input("pm", "head_of_government"),
    input("yan", "head_of_state", borduria),
    input("second", "head_of_state"),
    input("first", "head_of_state"),
  ]));
  assert.deepEqual(entries.map(({ personId }) => personId), ["yan", "zed", "first", "second", "pm"]);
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

test("a name the CIA's list refutes is no line of the list: its holder stands in, by the Factbook's word", () => {
  const rows = annotateLeaderDirectory([
    input("ana", "head_of_state", { personName: "Ana Sample", startDate: "2020-08-02" }),
    input("vandal", "head_of_government", { personName: "Mickey Vandal", startDate: "2020-08-02", personNameForms: [{ value: "Leo Premier", languageTag: "en", languageLabel: "English", nameRole: "native" }] }),
    input("other", "head_of_government", { personName: "Nobody Known", startDate: "2023-11-04", jurisdictionId: "j-2" }),
  ]);
  const list = (name: string, listedOn = "2025-09-25") => ({ listedOn, readOn: "2026-12-25", heads: [{ title: "Prime Min.", name }] });
  const factbook = (state: string, head: string) => ({ "Executive branch": { "chief of state": { text: state }, "head of government": { text: head } } });
  const places = {
    // The Factbook has the president lead the government, and the list has another prime minister.
    "j-1": topPosts([rows[0], rows[1]].map(leader), factbook("President Ana SAMPLE (since 2 August 2020)", "President Ana SAMPLE (since 2 August 2020)"), "2026-12-25", list("Leo PREMIER")),
    // One change of hands under two names.
    "j-2": topPosts([rows[2]].map(leader), factbook("", "Prime Minister Mia EXAMPLE (since 6 November 2023)"), "2026-12-25", list("Mia EXAMPLE", "2024-06-24")),
  };
  const entries = leaderDirectoryEntries(["j-1", "j-2"].flatMap((id) => underGivenNames(rows.filter(({ jurisdictionId }) => jurisdictionId === id), places[id as keyof typeof places], { councils: false })), (row) => startInPost(places[row.jurisdictionId as keyof typeof places][row.officeType], row));
  assert.doesNotMatch(JSON.stringify([entries, Object.values(places).map(ciaNames)]), /Vandal|Nobody/);
  assert.deepEqual(entries.map(({ personName, sourceId, offices, since }) => [personName, sourceId, offices.map(({ type, disputed }) => [type, disputed]), since]), [
    ["Ana Sample", "wikidata", [["head_of_state", undefined], ["head_of_government", undefined]], "2020-08-02"],
    ["Mia Example", "cia_factbook", [["head_of_government", undefined]], "2023-11-06"],
  ]);
  assert.match(ciaNames(places["j-1"])[0].words, /The name Wikidata gives for the prime minister is not shown, because the CIA’s list of world leaders of September 25, 2025 names Leo Premier in that post\./);
});

test("the members of a presidency are listed as members, and never as three chairs at once", () => {
  const entries = leaderDirectoryEntries(annotateLeaderDirectory(["ana", "tom", "leo"].map((id) => input(id, "head_of_state", { officeName: "Chairman of the Presidency of Ardenia" }))));
  assert.deepEqual(entries.map(({ offices }) => offices[0].name), Array(3).fill("Member of the Presidency of Ardenia"));
  const [alone] = leaderDirectoryEntries(annotateLeaderDirectory([input("ana", "head_of_state", { officeName: "Chairman of the Presidency of Ardenia" })]));
  assert.equal(alone.offices[0].name, "Chairman of the Presidency of Ardenia");
});
