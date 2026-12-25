import assert from "node:assert/strict";
import test from "node:test";

import { readFactbookDate, readFactbookSeats, readFactbookVotes, type FactbookVoteText } from "./factbook-votes";
import { nextVotes, type ElectionRecord } from "./next-votes";

const HOUSE = { next: "June 2027", seats: "99 (all directly elected)", name: "House of Representatives (Cámara)" };
const SENATE = { next: "June 2027", seats: "30 (all directly elected)", name: "Senate (S&eacute;nat)" };
const NONE = { next: null, seats: null, name: null };
const text = (executive: Partial<FactbookVoteText["executive"]>, ...chambers: FactbookVoteText["chambers"][number][]): FactbookVoteText => ({
  executive: { next: null, process: null, ...executive },
  chambers: [...chambers, NONE],
});

test("reads only plain dates, no more exactly than they are printed", () => {
  assert.equal(readFactbookDate("10 August 2027"), "2027-08-10");
  assert.equal(readFactbookDate("June 2027"), "2027-06");
  assert.equal(readFactbookDate("5 Sep 2025"), "2025-09-05");
  assert.equal(readFactbookDate("2027"), 2027);
  assert.equal(readFactbookDate("28 February 2027; note - the date was moved"), "2027-02-28");
  for (const vague of ["by January 2028", "fall 2026", "NA", "October 2028, with inauguration in January 2029", "no new date has been set for elections"]) {
    assert.equal(readFactbookDate(vague), null, vague);
  }
});

test("names what is chosen and who votes from the Factbook's own fields", () => {
  const votes = readFactbookVotes(
    text(
      { next: "<em>president: </em>February 2027", process: "president indirectly elected by a Federal Convention; the chancellor is elected later" },
      HOUSE,
      { ...SENATE, seats: "46 (15 directly elected; 1 appointed)" },
      { ...SENATE, name: "Council", seats: "69 (all appointed)" },
    ),
  );
  assert.deepEqual(votes, [
    { kind: "executive", office: "President", voters: "Indirect vote", date: "2027-02" },
    { kind: "chamber", office: "House of Representatives", voters: "Voters", date: "2027-06" },
    { kind: "chamber", office: "Senate", voters: "Voters; 1 seat by appointment", date: "2027-06" },
  ]);
});

test("a direct vote stays direct when the text goes on to say by what majority", () => {
  const [vote] = readFactbookVotes(text({ next: "April 2027", process: "president directly elected by absolute-majority popular vote in 2 rounds, if needed, for a 5-year term" }));
  assert.equal(vote.voters, "Voters, in up to two rounds");
});

test("a hereditary head of state is not up for election", () => {
  assert.deepEqual(readFactbookVotes(text({ next: "31 July 2027", process: "the monarchy is hereditary; following legislative elections, the monarch proposes a president" })), []);
});

const LAND = { id: "a", name: "Aland" };
const record = (electionDate: string, electionType: string, temporalClass: string, url: string | null = null): ElectionRecord => ({
  jurisdiction: { id: "a" },
  election: { electionDate, electionType },
  audit: { temporalClass, evidence: { sourceId: temporalClass === "source_dated_upcoming" ? "wikidata" : "ipu_parline" } },
  eventSourceUrl: url,
});
const run = (factbook: FactbookVoteText, elections: ElectionRecord[] = [], today = "2026-12-25") =>
  nextVotes({ countries: [LAND], factbook: new Map([["a", readFactbookVotes(factbook)]]), elections, factbookEdition: "2026-01-23", today });

test("contests of one month are one vote, and a day given for one is not lent to the others", () => {
  const { dated } = run(text({ next: "7 June 2027", process: "president directly elected by simple-majority popular vote" }, HOUSE, SENATE));
  assert.equal(dated.length, 1);
  assert.equal(dated[0].office, "President and both chambers");
  assert.equal(dated[0].date, "2027-06-07");
  assert.match(dated[0].certainty, /Day from the Factbook for the president; only the month for the rest\./);
});

test("two sources that differ are both named, and the date read later is shown", () => {
  const source = text({ next: "February 2027", process: "president indirectly elected by an assembly" });
  const { dated } = run(source, [record("2027-01-30", "presidential", "source_dated_upcoming", "https://www.wikidata.org/wiki/Q1")]);
  assert.equal(dated.length, 1);
  assert.equal(dated[0].date, "2027-01-30");
  assert.match(dated[0].certainty, /Sources differ: the Factbook says February 2027\./);
  assert.deepEqual(dated[0].sources, ["wikidata", "cia_factbook"]);
  assert.equal(dated[0].recordUrl, "https://www.wikidata.org/wiki/Q1");

  const [agreed] = run(source, [record("2027-02-14", "presidential", "source_dated_upcoming")]).dated;
  assert.match(agreed.certainty, /The Factbook gives the same month\./);
});

test("the Factbook's date for a legislature elected since its last edition is not used", () => {
  const held = record("2026-02-20", "legislative", "historical");
  assert.deepEqual(run(text({}, HOUSE), [held, record("2031-02-11", "legislative", "projection_due")]).dated, []);
  // The new term leads to the same year, so the date still stands.
  assert.equal(run(text({}, HOUSE), [held, record("2027-05-11", "legislative", "projection_due")]).dated.length, 1);
});

test("a vote known only by its year is counted apart, once a year", () => {
  const { dated, yearOnly } = run(text({ next: "2027", process: "president directly elected by popular vote" }), [record("2027-03-02", "legislative", "projection_due"), record("2028-03-02", "legislative", "projection_due")]);
  assert.deepEqual(dated, []);
  assert.deepEqual(yearOnly.map(({ year, office, source }) => [year, office, source]), [[2027, "president and legislature", "cia_factbook"], [2028, "legislature", "ipu_parline"]]);
  assert.deepEqual(run(text({}, HOUSE), [record("2027-03-02", "legislative", "projection_due")]).yearOnly, []);
});

test("past days are left out; a month that has begun may still hold the vote, and says so", () => {
  assert.deepEqual(run(text({ next: "24 December 2026", process: "president directly elected" })).dated, []);
  const [vote] = run(text({ next: "December 2026", process: "president directly elected" })).dated;
  assert.equal(vote.certainty, "Expected this month, as of January 2026. Not confirmed since.");
  assert.equal(vote.unconfirmed, true);
  assert.equal(run(text({ next: "January 2027", process: "president directly elected" })).dated[0].unconfirmed, false);
});

test("a seat count comes with the Factbook's own words on how the seats are filled", () => {
  assert.deepEqual(readFactbookSeats("3000 (all indirectly elected)"), { total: 3000, how: "All indirectly elected" });
  assert.deepEqual(readFactbookSeats("99"), { total: 99, how: null });
  assert.equal(readFactbookSeats("NA"), null);
  assert.equal(readFactbookSeats(null), null);
});
