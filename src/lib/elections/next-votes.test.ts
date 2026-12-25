import assert from "node:assert/strict";
import test from "node:test";

import { electionLines } from "@/lib/country/elections";
import type { FactbookVote } from "@/lib/country/factbook-elections";
import { dueInWords, nextVotes } from "./next-votes";

type Rows = Parameters<typeof electionLines>[0];

const EDITION = "2026-01-23";
const LAND = { id: "a", name: "Aland" };
const HOUSES = [{ id: "house", name: "House" }, { id: "senate", name: "Senate" }];
const vote = (office: FactbookVote["office"], date: string, about: string | null = null): FactbookVote => ({ office, name: { executive: "Presidential", lower: "House", upper: "Senate" }[office] + " election", date, about, how: null, counted: false, whole: false });
const record = (electionDate: string, electionType: string, temporalClass: string, url: string | null = null) =>
  ({
    election: { id: `${electionType} ${electionDate}`, electionDate, electionType, electionName: `2027 Aland ${electionType} election`, bodyId: electionType === "legislative" ? "house" : null, turnoutPercent: null },
    audit: { temporalClass, sourceEventStatus: "tentative", evidence: { sourceId: temporalClass === "source_dated_upcoming" ? "wikidata" : "ipu_parline", retrievedAt: null } },
    eventSourceUrl: url,
  }) as unknown as Rows[number];
const run = (factbookExpected: FactbookVote[], rows: Rows = [], today = "2026-12-25") =>
  nextVotes([LAND], new Map([["a", electionLines(rows, { place: "Aland", today, edition: EDITION, chambers: HOUSES, factbookExpected })]]), today);

test("contests of one month are one vote, and a day given for one is not lent to the others", () => {
  const { dated } = run([vote("executive", "2027-06-07"), vote("lower", "2027-06"), vote("upper", "2027-06")]);
  assert.equal(dated.length, 1);
  assert.equal(dated[0].votes, "Presidential, House and Senate elections");
  assert.equal(dated[0].when, "June 7, 2027");
  assert.match(dated[0].certainty, /^Expected by the CIA World Factbook\. Only the month is known for the House and Senate elections\.$/);
});

test("two sources that differ are both named, and the date of the event's own record is shown", () => {
  const { dated } = run([vote("executive", "2027-02")], [record("2027-01-30", "presidential", "source_dated_upcoming", "https://www.wikidata.org/wiki/Q1")]);
  assert.equal(dated.length, 1);
  assert.equal(dated[0].when, "January 30, 2027");
  assert.match(dated[0].certainty, /On record, while the Factbook gives February 2027\./);
  assert.deepEqual(dated[0].sources, ["wikidata", "cia_factbook"]);
  assert.equal(dated[0].recordUrl, "https://www.wikidata.org/wiki/Q1");

  const [agreed] = run([vote("executive", "2027-02")], [record("2027-02-14", "presidential", "source_dated_upcoming")]).dated;
  assert.match(agreed.certainty, /The CIA World Factbook gives the same month\./);
});

test("a vote known only by its year is kept apart, and still is the country's next one", () => {
  const { dated, yearOnly, next } = run([vote("executive", "2027")], [record("2028-03-02", "legislative", "projection_due")]);
  assert.deepEqual(dated, []);
  assert.deepEqual(yearOnly.map(({ year, kind, source }) => [year, kind, source]), [[2027, "presidential", "cia_factbook"], [2028, "legislative", "ipu_parline"]]);
  assert.equal(next.get("a")?.when, "2027");
  assert.equal(dueInWords(yearOnly), "a presidential election in Aland; a legislative election in Aland");
});

test("a month that has begun may still hold the vote, and says so", () => {
  assert.deepEqual(run([vote("executive", "2026-12-24")]).dated, []);
  const [begun] = run([vote("executive", "2026-12")]).dated;
  assert.equal(begun.certainty, "Expected this month, and not confirmed since.");
  assert.equal(begun.unconfirmed, true);
  assert.equal(run([vote("executive", "2027-01")]).dated[0].unconfirmed, false);
});

test("a word before a date stays with it", () => {
  assert.equal(run([vote("lower", "2028-01", "by")]).dated[0].when, "By January 2028");
});
