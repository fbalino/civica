import assert from "node:assert/strict";
import test from "node:test";

import { cabinetOf, lastChange, postToday, postWithoutPlace, roleInWords, type LeaderRow } from "./leaders";

const EDITION = "2026-01-23";
const row = (personName: string, startDate: string | null, more: Partial<LeaderRow> = {}): LeaderRow => ({ personName, startDate, officeName: "Prime Minister of Ardenia", officeType: "head_of_government", partyName: null, endDate: null, isCurrent: true, ...more });
const today = (rows: readonly LeaderRow[], person: string | null, since: string | null = null) =>
  postToday(rows, "head_of_government", person === null ? null : { title: "Prime Minister", person, since, until: null }, EDITION);

test("two spellings of one person are one person", () => {
  for (const [record, printed] of [["Ana Sample", "Ana Maria Sample Ruiz"], ["Abdel Fattah al-Sample", "Abd-al-Fattah al-Sample Abd-al-Rahman"], ["Leo X", "Wachira Sample"]] as const) {
    assert.equal(today([row(record, "2019-03-01")], printed, "2021-11-11")?.other, null, `${record} and ${printed}`);
  }
  // Half a name in common is enough when both took office on the same days.
  assert.equal(today([row("Alyaksandr Samplenka", "2019-03-01")], "Alexander Samplenko", "2019-03-04")?.other, null);
});

test("where the sources name two people, both stand: the later start first, and of one day the dated edition's", () => {
  for (const [since, first, second] of [["2025-01-07", "Tom Example", "Ana Sample"], ["2016-01-01", "Ana Sample", "Tom Example"], ["2020-08-02", "Tom Example", "Ana Sample"], ["2020-08-04", "Tom Example", "Ana Sample"], [null, "Ana Sample", "Tom Example"]] as const) {
    const post = today([row("Ana Sample", "2020-08-02")], "Tom Example", since);
    assert.deepEqual([post?.holder.person, post?.other?.holder.person, post?.before], [first, second, null], String(since));
  }
  // A son carries his father's name.
  assert.equal(today([row("Leo bin Tom Al Sample", "2015-01-23")], "Mia bin Leo bin Tom Al Sample", "2022-09-27")?.holder.person, "Mia bin Leo bin Tom Al Sample");
});

test("people recorded in one post from one day hold it together", () => {
  const members = ["Ana Sample", "Tom Example", "Leo Third"].map((name) => row(name, "2022-11-16", { officeType: "head_of_state", officeName: "Chairman of the Presidency of Ardenia", partyName: "Green List" }));
  const post = postToday(members, "head_of_state", null, EDITION);
  assert.deepEqual([post?.holder.person, post?.holder.party], ["Ana Sample, Tom Example and Leo Third", null]);
  assert.match(post?.holder.post ?? "", /^Members of the Presidency/);
});

test("a post the source gives for a period is nobody's once the period is over", () => {
  const post = (since: string) => postToday([row("Ana Sample", since)], "head_of_government", { title: "Captain", person: "Tom Example", since: null, until: "2026-03-31" }, EDITION, "2026-12-25");
  assert.deepEqual([post("2025-04-01"), post("2026-10-01")?.holder.person], [null, "Ana Sample"]);
});

test("a post several people share, or a body recorded as its holder, is no disagreement", () => {
  const shared = postToday([row("Ana Sample", "2025-01-01")], "head_of_government", { title: "Co-prince", person: "Tom Example", since: "2017-05-14", until: null }, EDITION);
  assert.deepEqual([shared?.holder.person, shared?.other], ["Ana Sample", null]);
  assert.equal(today([row("Ardenian Federal Council", null)], "Tom Example", "2026-01-01")?.holder.person, "Tom Example");
});

test("the last change is the later of the two posts, and unknown when one of them is", () => {
  const post = (person: string, since: string | null) => today([row(person, since)], null);
  assert.equal(lastChange([post("Ana Sample", "2025-03-01"), post("Tom Example", "2025-05-08")])?.holder.person, "Tom Example");
  assert.equal(lastChange([post("Ana Sample", "2025-03-01"), null])?.holder.person, "Ana Sample");
  assert.equal(lastChange([post("Ana Sample", "2025-03-01"), post("Tom Example", null)]), null);
  const disputed = (printed: string) => today([row("Ana Sample", "2020-08-02")], "Tom Example", printed);
  // Whoever is right, the other post changed later; or the day is one and the same.
  assert.equal(lastChange([disputed("2021-01-01"), post("Leo Third", "2022-01-01")])?.holder.person, "Leo Third");
  assert.equal(lastChange([disputed("2020-08-02"), post("Leo Third", "2020-08-02")])?.holder.person, "Leo Third");
  assert.equal(lastChange([disputed("2021-01-01"), post("Leo Third", "2020-12-01")]), null);
  assert.equal(lastChange([null, null]), null);
});

test("a record that starts after the archived edition contradicts nothing", () => {
  assert.equal(today([row("Ana Sample", "2026-07-20")], "Tom Example", "2024-07-05")?.other, null);
});

test("the Factbook can date a record that has no day, and says that it did", () => {
  const post = today([row("Ana Sample", null)], "Ana Sample", "2025-11-28");
  assert.deepEqual([post?.holder.since, post?.source, post?.datedBy], ["2025-11-28", "wikidata", "cia"]);
});

test("the record before is one that came earlier in the same post", () => {
  const rows = [row("Ana Sample", "2026-07-20"), row("Tom Example", "2024-07-05", { isCurrent: false }), row("Leo Later", "2026-09-01", { isCurrent: false }), row("Mia Regent", "2025-01-01", { isCurrent: false, officeName: "Governor-General of Ardenia" })];
  assert.equal(today([row("Ana Sample", "2023-10-30"), row("Mia Long-Ago", "2003-01-01", { isCurrent: false })], null)?.before, null);
  assert.equal(today(rows, null)?.before?.person, "Tom Example");
});

test("posts and roles read without the place and without abbreviations", () => {
  assert.deepEqual(["monarch of Ardenia", "Prime Minister of the State of Ardenia", "President of the Council of Ministers", "Head of Government"].map(postWithoutPlace), ["Monarch", "Prime Minister", "President of the Council of Ministers", "Head of Government"]);
  assert.deepEqual(["Min. of Labor & Social Affairs", "Vice Pres.", "Min. for the Environment", "Min. Without Portfolio", "Sec. of State for Defense"].map(roleInWords), ["Labor and Social Affairs", "Vice President", "Environment", "Minister Without Portfolio", "Secretary of State for Defense"]);
});

test("a cabinet is the current one, without the two highest posts", () => {
  const rows = [row("Ana Sample", "2025-01-01"), row("Leo Example", null, { officeType: "cabinet", officeName: "Min. of Health" }), row("Tom Before", null, { officeType: "cabinet", officeName: "Min. of Health", isCurrent: false })];
  assert.deepEqual(cabinetOf(rows), [{ person: "Leo Example", role: "Health" }]);
});
