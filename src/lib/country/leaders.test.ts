import assert from "node:assert/strict";
import test from "node:test";

import { besideList, cabinetOf, isOvertaken, lastChange, postToday, postWithoutPlace, roleInWords, rosterBefore, settlePosts, startAsKnown, type LeaderRow } from "./leaders";
import { startInPost, topPosts } from "./top-posts";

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
  // Only one of them chairs it at a time, so none is called the chair.
  assert.deepEqual(post?.each?.map(({ post: title }) => title), Array(3).fill("Member of the Presidency of Ardenia"));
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

test("holders of a co-post from different days all stand, and the last to come is the last change", () => {
  const rows = [row("Ana Sample", "2025-03-09", { officeType: "head_of_state", officeName: "French co-prince of Ardenia" }), row("Tom Example", "2017-05-01", { officeType: "head_of_state", officeName: "French co-prince of Ardenia" })];
  const printed = (second: string) => ({ title: "Co-prince", person: "Tom Example", since: "2017-05-14", until: null, together: [{ person: second, since: "2025-03-09" }] });
  const agreed = postToday(rows, "head_of_state", printed("Ana Sample"), EDITION);
  assert.deepEqual([agreed?.holder.person, agreed?.instead, agreed?.each?.map(({ since }) => since)], ["Tom Example and Ana Sample", undefined, ["2017-05-14", "2025-03-09"]]);
  assert.deepEqual([lastChange([agreed])?.holder.person, lastChange([agreed])?.holder.since], ["Ana Sample", "2025-03-09"]);
  // Where the Factbook names somebody else for one of them, nobody can say when the post last changed.
  assert.equal(lastChange([postToday(rows, "head_of_state", printed("Mia Other"), EDITION)]), null);
});

test("a start is no more exact than the record knows it", () => {
  assert.deepEqual([startAsKnown("2024-01-01"), startAsKnown("2024-01-01", "2024-01-22"), startAsKnown("2023-01-01", "2023-01-01"), startAsKnown("2017-05-01", "2017-05-14"), startAsKnown("2017-05-01"), startAsKnown("2017-05-14"), startAsKnown(null)], ["2024", "2024", "2023-01-01", "2017-05", "2017-05-01", "2017-05-14", null]);
  const dated = today([row("Ana Sample", "2024-01-01")], "Ana Sample", "2024-01-22");
  assert.deepEqual([dated?.holder.since, dated?.datedBy], ["2024-01-22", "cia"]);
  // Known only to the year, the one post may have changed hands after the other.
  assert.equal(lastChange([today([row("Ana Sample", "2024-01-01")], null), today([row("Tom Example", "2024-06-01")], null)]), null);
});

test("an older president is told as an old record, and never as a second one", () => {
  const post = (person: string, since: string, title = "President of Ardenia") => postToday([row(person, since, { officeName: title })], "head_of_government", null, EDITION);
  const { head, state } = settlePosts(post("Ana Sample", "2016-04-06"), post("Tom Example", "2026-05-24"));
  assert.deepEqual([head, state?.holder.person, state?.outdated?.holder.person], [null, "Tom Example", "Ana Sample"]);
  // A prime minister in office before the president is no contradiction.
  assert.equal(settlePosts(post("Ana Sample", "2016-04-06", "Prime Minister of Ardenia"), post("Tom Example", "2026-05-24")).head?.holder.person, "Ana Sample");
});

test("a roster row its holder has left for a higher post is no post of today", () => {
  const seat = (personName: string, officeName: string, officeType = "cabinet") => row(personName, null, { officeName, officeType });
  const rows = [seat("Guy SAMPLE", "Vice Pres.", "deputy_head"), seat("Ana Example", "Min. of Finance"), seat("Leo Third", "Min. of Health")];
  const highest = [{ person: "Guy Sample", post: "President", party: null, since: "2026-01-01" }, { person: "Ana Example", post: "Prime Minister", party: null, since: "2026-02-01" }];
  assert.deepEqual(cabinetOf(rows, highest, "2025-04-10").map(({ person }) => person), ["Leo Third"]);
  // On a roster made since, a prime minister can hold a ministry too, but no president is a vice president.
  assert.deepEqual(cabinetOf(rows, highest, "2026-06-01").map(({ person }) => person), ["Ana Example", "Leo Third"]);
  // The highest posts are told from dated sources: an older roster adds no second president. Those of other bodies stay.
  const official = (officeName: string) => isOvertaken(seat("Eva Else", officeName, "official"), highest, "2025-04-10");
  assert.deepEqual(["Pres., Swiss Confederation", "Head of Govt.", "Head of State (Co-Prince)", "Pres., Senate", "Pres., Supreme Court", "Chair, Swiss National Bank"].map(official), [true, true, true, false, false, false]);
  // A single name in common is not the same person.
  assert.equal(cabinetOf([seat("Ana Sample", "Vice Pres.", "deputy_head")], highest, "2025-04-10").length, 1);
});

test("a cabinet is the current one, without the two highest posts", () => {
  const rows = [row("Ana Sample", "2025-01-01"), row("Leo Example", null, { officeType: "cabinet", officeName: "Min. of Health" }), row("Tom Before", null, { officeType: "cabinet", officeName: "Min. of Health", isCurrent: false })];
  assert.deepEqual(cabinetOf(rows), [{ person: "Leo Example", role: "Health", all: null }]);
  // Two posts stand under a name. The rest are counted there, and all of them are kept.
  const busy = ["Min. of Health", "Min. of Culture", "Min. of Sport"].map((officeName) => row("Leo Example", null, { officeType: "cabinet", officeName }));
  assert.deepEqual(cabinetOf(busy), [{ person: "Leo Example", role: "Health; Culture; 1 more", all: "Health; Culture; Sport" }]);
});

test("the one before held the same post: no stand-in of a crown, and no president filed as premier too", () => {
  const crown = (officeName: string, personName: string, startDate: string, isCurrent: boolean) => row(personName, startDate, { officeType: "head_of_state", officeName, isCurrent });
  const before = (officeName: string) => postToday([crown(officeName, "Leo X", "2022-09-08", true), crown(officeName, "Tom Example", "2014-03-28", false)], "head_of_state", null, EDITION)?.before?.person;
  assert.deepEqual([before("monarch of Ardenia"), before("President of Ardenia")], [undefined, "Tom Example"]);
  const president = row("Ana Sample", "2025-06-04", { officeType: "head_of_state", officeName: "President of Ardenia" });
  const premiers = [row("Mia Other", "2026-07-01"), row("Ana Sample", "2025-06-04", { isCurrent: false })];
  assert.equal(postToday([president, ...premiers], "head_of_government", null, EDITION)?.before, null);
  // A president who later became premier was the president before.
  assert.equal(postToday([{ ...president, personName: "Leo Third", startDate: "2026-01-23" }, { ...president, isCurrent: false }, row("Ana Sample", "2026-05-08")], "head_of_state", null, EDITION)?.before?.person, "Ana Sample");
});

test("two days of one inauguration are one, the day the Factbook prints", () => {
  const both = (state: string, government: string) => [row("Ana Sample", state, { officeType: "head_of_state", officeName: "President of Ardenia" }), row("Ana Sample", government, { officeName: "President of Ardenia" })];
  const printed = { "Executive branch": { "chief of state": { text: "President Ana SAMPLE (since 1 October 2024)" }, "head of government": { text: "President Ana SAMPLE (since 1 October 2024)" } } };
  const starts = (rows: LeaderRow[]) => { const { head_of_state, head_of_government } = topPosts(rows, printed, "2026-12-25", null); return [head_of_state?.holder.since, head_of_government?.holder.since]; };
  assert.deepEqual(starts(both("2024-10-01", "2024-09-30")), ["2024-10-01", "2024-10-01"]);
  assert.deepEqual(starts(both("2024-08-23", "2024-10-01")), ["2024-08-23", "2024-10-01"]);
});

test("a list of leaders dates a term as the country's page does, and says whose day it is", () => {
  const printed = (text: string) => ({ "Executive branch": { "head of government": { text } } });
  const start = (stored: string | null, text: string) => { const own = row("Ana Sample", stored); return startInPost(topPosts([own], printed(text), "2026-12-25", null).head_of_government, own); };
  const FACTBOOK = "Prime Minister Ana SAMPLE (since 10 September 2013)";
  assert.deepEqual(start(null, FACTBOOK), { since: "2013-09-10", byFactbook: true });
  assert.deepEqual(start("2013-01-01", FACTBOOK), { since: "2013-09-10", byFactbook: true });
  assert.deepEqual(start("2013-09-11", FACTBOOK), { since: "2013-09-11", byFactbook: false });
  assert.deepEqual(start("2013-01-01", "Prime Minister (vacant)"), { since: "2013", byFactbook: false });
  // The Factbook names somebody else: its day is not hers.
  assert.deepEqual(start("2013-09-11", "Prime Minister Tom EXAMPLE (since 9 December 2024)"), { since: "2013-09-11", byFactbook: false });
});

test("a list of world leaders newer than the Factbook is the CIA's later word", () => {
  const on = (listedOn: string, name: string, title = "Prime Min.") => ({ listedOn, readOn: "2026-12-25", heads: [{ title: "Pres.", name: "Mia PRESIDENT" }, { title, name }] });
  const printed = (person: string, since: string | null) => ({ title: "Prime Minister", person, since, until: null });
  const beside = (since: string | null, factbook: ReturnType<typeof printed> | null, list: ReturnType<typeof on>, rows = [row("Ana Sample", since)]) => besideList(postToday(rows, "head_of_government", factbook, EDITION), factbook, list, EDITION);
  const names = (post: ReturnType<typeof beside>) => [post?.holder.person, post?.source, post?.holder.since, post?.other?.holder.person, post?.contested?.since];

  // Wikidata and the archived Factbook agree, and the list has somebody else since: both stand, and nobody is dated by the list.
  assert.deepEqual(names(beside("2022-10-27", printed("Ana Sample", "2022-10-27"), on("2026-11-03", "Leo Kadhim al-NEWCOMER"))), ["Leo Kadhim al-Newcomer", "roster", null, "Ana Sample", undefined]);
  // A list older than the Factbook, or than the term, contradicts nothing.
  assert.deepEqual(names(beside("2022-10-27", printed("Ana Sample", "2022-10-27"), on("2025-11-03", "Tom BEFORE"))), ["Ana Sample", "wikidata", "2022-10-27", undefined, undefined]);
  assert.deepEqual(names(beside("2026-11-20", printed("Tom Before", "2022-10-27"), on("2026-11-03", "Tom BEFORE"))), ["Ana Sample", "wikidata", "2026-11-20", undefined, undefined]);
  // A list newer than the term that still has the one before does.
  assert.deepEqual(names(beside("2026-03-01", printed("Tom Before", "2022-10-27"), on("2026-11-03", "Tom BEFORE"))), ["Tom Before", "roster", "2022-10-27", "Ana Sample", undefined]);
  // It agrees with Wikidata: the Factbook's name is the one before, and refutes a first day that is not later than its own.
  assert.deepEqual(names(beside("2022-10-17", printed("Tom Before", "2022-10-13"), on("2026-11-03", "Ana Maria SAMPLE (Acting)"))), ["Ana Sample", "wikidata", null, undefined, "2022-10-17"]);
  assert.deepEqual(names(beside("2025-12-20", printed("Tom Before", "2022-10-13"), on("2026-11-03", "Ana SAMPLE"))), ["Ana Sample", "wikidata", "2025-12-20", undefined, undefined]);
  // A given name millions share is not the same person.
  assert.equal(beside("2022-10-27", null, on("2026-11-03", "Muhammad Ali NEWCOMER"), [row("Mohammed Shia al-Sample", "2022-10-27")])?.other?.holder.person, "Mohammed Shia al-Sample");
  // Wikidata has nobody.
  assert.deepEqual(names(beside(null, printed("Tom Before", "2022-10-13"), on("2026-11-03", "Ana SAMPLE, Dr."), [])), ["Ana Sample", "roster", null, undefined, undefined]);
  // Another post, or two people in one, says nothing of this one.
  assert.equal(beside("2022-10-27", null, on("2026-11-03", "Leo NEWCOMER", "Dep. Prime Min."))?.other, null);
  assert.equal(beside("2022-10-27", null, { ...on("2026-11-03", "Leo NEWCOMER"), heads: [{ title: "Prime Min.", name: "Leo NEWCOMER" }, { title: "Prime Min.", name: "Mia OTHER" }] })?.other, null);
});

test("a cabinet list older than the head of government says so", () => {
  const head = today([row("Ana Sample", "2025-10-21")], null);
  assert.equal(rosterBefore(head, "2025-05-23"), "It was printed before Ana Sample took office on October 21, 2025.");
  assert.deepEqual([rosterBefore(head, "2025-10-21"), rosterBefore(head, null), rosterBefore(null, "2025-05-23")], [null, null, null]);
});
