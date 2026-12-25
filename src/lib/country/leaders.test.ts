import assert from "node:assert/strict";
import test from "node:test";

import { cabinetOf, lastChange, postToday, postWithoutPlace, roleInWords, type LeaderRow } from "./leaders";

const EDITION = "2026-01-23";
const row = (personName: string, startDate: string | null, more: Partial<LeaderRow> = {}): LeaderRow => ({ personName, startDate, officeName: "Prime Minister of Ardenia", officeType: "head_of_government", partyName: null, endDate: null, isCurrent: true, ...more });
const today = (rows: readonly LeaderRow[], person: string | null, since: string | null = null) =>
  postToday(rows, "head_of_government", person === null ? null : { title: "Prime Minister", person, since }, EDITION);

test("two spellings of one person are one person", () => {
  for (const [record, printed] of [["Ana Sample", "Ana Maria Sample Ruiz"], ["Abdel Fattah al-Sample", "Abd-al-Fattah al-Sample Abd-al-Rahman"], ["Leo X", "Wachira Sample"]] as const) {
    assert.equal(today([row(record, "2019-03-01")], printed, "2021-11-11")?.other, null, `${record} and ${printed}`);
  }
  // Half a name in common is enough when both took office on the same days.
  assert.equal(today([row("Alyaksandr Samplenka", "2019-03-01")], "Alexander Samplenko", "2019-03-04")?.other, null);
});

test("where the sources name two people, both stand and neither is chosen", () => {
  for (const since of ["2025-01-07", "2016-01-01", "2020-08-02", "2020", null]) {
    const post = today([row("Ana Sample", "2020-08-02")], "Tom Example", since);
    assert.deepEqual([post?.holder.person, post?.other?.holder.person, post?.before], ["Ana Sample", "Tom Example", null], String(since));
  }
  // A son carries his father's name.
  assert.equal(today([row("Leo bin Tom Al Sample", "2015-01-23")], "Mia bin Leo bin Tom Al Sample", "2022-09-27")?.other?.holder.person, "Mia bin Leo bin Tom Al Sample");
});

test("a post several people share, or a body recorded as its holder, is no disagreement", () => {
  const shared = postToday([row("Ana Sample", "2025-01-01")], "head_of_government", { title: "Co-prince", person: "Tom Example", since: "2017-05-14" }, EDITION);
  assert.deepEqual([shared?.holder.person, shared?.other], ["Ana Sample", null]);
  assert.equal(today([row("Ardenian Federal Council", null)], "Tom Example", "2026-01-01")?.holder.person, "Tom Example");
});

test("the last change is the later of the two posts, and unknown when one of them is", () => {
  const post = (person: string, since: string | null) => today([row(person, since)], null);
  assert.equal(lastChange([post("Ana Sample", "2025-03-01"), post("Tom Example", "2025-05-08")])?.holder.person, "Tom Example");
  assert.equal(lastChange([post("Ana Sample", "2025-03-01"), null])?.holder.person, "Ana Sample");
  assert.equal(lastChange([post("Ana Sample", "2025-03-01"), post("Tom Example", null)]), null);
  assert.equal(lastChange([today([row("Ana Sample", "2020-08-02")], "Tom Example", "2021-01-01"), post("Leo Third", "2022-01-01")]), null);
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
