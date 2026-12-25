import assert from "node:assert/strict";
import test from "node:test";

import { cabinetOf, postToday, postWithoutPlace, roleInWords, type LeaderRow } from "./leaders";

const EDITION = "2026-01-23";
const row = (personName: string, startDate: string | null, more: Partial<LeaderRow> = {}): LeaderRow => ({ personName, startDate, officeName: "Prime Minister of Ardenia", officeType: "head_of_government", partyName: null, endDate: null, isCurrent: true, ...more });
const today = (rows: readonly LeaderRow[], person: string | null, since: string | null = null) =>
  postToday(rows, "head_of_government", person === null ? null : { title: "Prime Minister", person, since }, EDITION);

test("two spellings of one person are one person", () => {
  for (const [record, printed] of [["Alyaksandr Samplenka", "Alexander Samplenko"], ["Ana Sample", "Ana Maria Sample Ruiz"], ["Leo Sample", "Leo Sample"]] as const) {
    assert.equal(today([row(record, "2020-03-01")], printed, "2020-03-01")?.other, null, `${record} and ${printed}`);
  }
});

test("where the sources name two people, the later start is shown and the other is named", () => {
  const stale = today([row("Ana Sample", "2017-01-01")], "Tom Example", "2025-01-07");
  assert.deepEqual([stale?.holder.person, stale?.source, stale?.other?.holder.person, stale?.tied], ["Tom Example", "cia", "Ana Sample", false]);
  const newer = today([row("Ana Sample", "2025-03-01")], "Tom Example", "2021-10-01");
  assert.deepEqual([newer?.holder.person, newer?.source, newer?.other?.holder.person], ["Ana Sample", "wikidata", "Tom Example"]);
});

test("a record that starts after the archived edition contradicts nothing", () => {
  assert.equal(today([row("Ana Sample", "2026-07-20")], "Tom Example", "2024-07-05")?.other, null);
});

test("two names with one first day are a tie, and nobody is chosen", () => {
  assert.equal(today([row("Ana Sample", "2020-08-02")], "Tom Example", "2020-08-02")?.tied, true);
});

test("the Factbook can date a record that has no day, and says that it did", () => {
  const post = today([row("Ana Sample", null)], "Ana Sample", "2025-11-28");
  assert.deepEqual([post?.holder.since, post?.source, post?.datedBy], ["2025-11-28", "wikidata", "cia"]);
});

test("the record before is one that came earlier in the same post", () => {
  const rows = [row("Ana Sample", "2026-07-20"), row("Tom Example", "2024-07-05", { isCurrent: false }), row("Leo Later", "2026-09-01", { isCurrent: false })];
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
