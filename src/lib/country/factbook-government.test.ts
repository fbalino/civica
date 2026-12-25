import assert from "node:assert/strict";
import test from "node:test";

import { chambersOf, personInWords, postOf, presidentialVoteDates, presidentialVotes, unreadVote } from "./factbook-government";

const executive = (fields: Record<string, string>) => ({ "Executive branch": Object.fromEntries(Object.entries(fields).map(([key, text]) => [key, { text }])) });

test("a name printed with its family part in capitals reads as people write it", () => {
  assert.deepEqual(
    ["Ana SAMPLE Ruiz", "King LEO III", "XI Example", "Denis SAMPLE-Two", "Tom VAN DER Berg", "J.B. O'SAMPLE"].map(personInWords),
    ["Ana Sample Ruiz", "King Leo III", "Xi Example", "Denis Sample-Two", "Tom Van der Berg", "J.B. O'Sample"],
  );
});

test("a post is its title, its holder and the date as far as the source gives it", () => {
  const read = (text: string) => postOf(executive({ "head of government": text }), "head of government");
  assert.deepEqual(read("Prime Minister Ana SAMPLE (since 6 May 2025)"), { title: "Prime Minister", person: "Ana Sample", since: "2025-05-06", until: null });
  assert.deepEqual(read("Crown Prince and Prime Minister LEO BIN TOM Al Sample (since April 2018)"), { title: "Crown Prince and Prime Minister", person: "Leo bin Tom Al Sample", since: "2018-04", until: null });
  assert.deepEqual(read("Taoiseach (Prime Minister) Ana SAMPLE (since 1997)")?.since, "1997");
});

test("a line without a title is a name alone, and a remit, a style or a rank is no part of one", () => {
  const read = (text: string) => { const post = postOf(executive({ "head of government": text }), "head of government"); return post && [post.title, post.person, post.until]; };
  assert.deepEqual(read("Ana SAMPLE (since 10 September 2025)"), ["", "Ana Sample", null]);
  assert.deepEqual(read("Secretary of State for Foreign and Political Affairs Ana SAMPLE (since 8 January 2020)"), ["Secretary of State for Foreign and Political Affairs", "Ana Sample", null]);
  assert.deepEqual(read("King Sultan LEO ibni al-Marhum Sultan Sample (since 31 January 2024)"), ["King", "Sultan Leo ibni al-Marhum Sultan Sample", null]);
  assert.deepEqual(read("Administrator Air Vice-Marshal Tom EXAMPLE"), ["Administrator", "Tom Example", null]);
  assert.deepEqual(read("Captains Regent Ana SAMPLE and Tom EXAMPLE (for the period 1 October 2025 - 31 March 2026)"), ["Captains Regent", "Ana Sample and Tom Example", "2026-03-31"]);
});

test("a vacant post, a deputy, or a line that is a sentence names nobody", () => {
  for (const text of ["President (vacant)", "Vice President Ana SAMPLE (since 11 September 2023)", "overall Leader ANA Sample is effectively the head of government"]) {
    assert.equal(postOf(executive({ "head of government": text }), "head of government"), null, text);
  }
  assert.equal(postOf(undefined, "chief of state"), null);
});

test("two rounds are read whole, with the winner and the remainder", () => {
  const [vote, ...rest] = presidentialVotes(
    executive({ "election results": "<em><br>2024: </em>Ana SAMPLE elected president in second round; percent of vote in first round - Ana SAMPLE (GL) 46.2%, Leo EXAMPLE (NU) 28.2%, other 25.6%; percent of vote in second round - Ana SAMPLE 52.1%, Leo EXAMPLE 47.9%" }),
  );
  assert.equal(rest.length, 0);
  assert.deepEqual([vote.year, vote.office, vote.elected], [2024, "president", "ana-sample"]);
  assert.deepEqual(vote.first.map(({ short, party, share, remainder }) => [short, party, share, remainder]), [["Sample", "GL", 46.2, false], ["Example", "NU", 28.2, false], ["Other", null, 25.6, true]]);
  assert.deepEqual(vote.runoff?.map(({ id, share }) => [id, share]), [["ana-sample", 52.1], ["leo-example", 47.9]]);
});

test("a result with a part this page cannot place is left to the text", () => {
  const read = (text: string) => presidentialVotes(executive({ "election results": text }));
  // Only one of two rounds; a vote inside a parliament; a list with a broken share; two spellings of one candidate.
  assert.deepEqual(read("2020: Ana SAMPLE elected president in second round; percent of vote in second round - Ana SAMPLE (GL) 52%, Leo EXAMPLE (NU) 48%"), []);
  assert.deepEqual(read("2022: Ana SAMPLE elected president; Federal Parliament percent of vote in first round - Ana SAMPLE (GL) 60%, Leo EXAMPLE (NU) 40%"), []);
  assert.deepEqual(read("2022: Ana SAMPLE elected president; percent of vote - Ana SAMPLE (GL) 60%, Leo EXAMPLE (NU) 3.95, Tom THIRD (X) 2%"), []);
  assert.deepEqual(read("2022: Ana SAMPLE elected president in second round; percent of vote in first round - Ana SAMPLE (GL) 40%, Leo EXAMPLES (NU) 35%, other 25%; percent of vote in second round - Ana SAMPLE 52%, Leo EXAMPLE 48%"), []);
});

test("slips of punctuation do not hide a result, and nothing else is taken for one", () => {
  const shares = (text: string) => presidentialVotes(executive({ "election results": text })).map(({ year, first, runoff }) => [year, ...[first, runoff ?? []].map((round) => round.map(({ short, party, share }) => `${short} ${party} ${share}`).join(", "))]);
  assert.deepEqual(shares("2023: Ana SAMPLE elected president in second round: percent vote in first round - Leo EXAMPLE (FR) 36.7%, Ana SAMPLE (PL) 30%, Bea THIRD 23.8% (JxC/PRO), 35 other candidates 9.5%; percent of vote second round - Ana SAMPLE 55.7%, Leo EXAMPLE 44.3% (2023)"), [[2023, "Example FR 36.7, Sample PL 30, Third JxC/PRO 23.8, Other null 9.5", "Sample null 55.7, Example null 44.3"]]);
  assert.deepEqual(shares("2025- Ana SAMPLE reelected president; percent of vote - Ana SAMPLE (GL) 60%, Leo EXAMPLE (NU) 38%); on 16 February 2025, Tom THIRD reappointed prime minister by parliamentary vote, 105-1"), [[2025, "Sample GL 60, Example NU 38", ""]]);
  // A list that goes on after a semicolon is not cut short.
  assert.deepEqual(shares("2025: Ana SAMPLE elected president; percent of vote - Ana SAMPLE (GL) 50%, Leo EXAMPLE (NU) 30%; Tom THIRD (X) 20 %"), [[2025, "Sample GL 50, Example NU 30, Third X 20", ""]]);
});

test("an older vote never passes for the last one", () => {
  const older = "2018: Leo EXAMPLE elected president; percent of vote - Leo EXAMPLE (NU) 60%, Tom THIRD (X) 40%";
  const newest = (text: string) => { const government = executive({ "election results": `${text} ${older}` }); return [unreadVote(government)?.year ?? null, presidentialVotes(government)[0]?.year]; };
  // One candidate under two spellings, a disputed result, and a list without its label.
  assert.deepEqual(newest("2023: Ana SAMPLES elected president in second round; percent of vote in first round - Ana SAMPLES (GL) 60%, Leo EXAMPLE (NU) 40%; percent of vote in second round - Ana SAMPLE 52%, Leo EXAMPLE 48%"), [2023, 2018]);
  assert.deepEqual(newest("2024: official results disputed; Ana SAMPLE was declared the winner; percent of vote - Ana SAMPLE (GL) 52%, Leo EXAMPLE (NU) 43%"), [2024, 2018]);
  assert.deepEqual(newest("2024: Ana SAMPLE reelected president in first round - Ana SAMPLE (GL) 90%, Leo EXAMPLE (NU) 10%"), [2024, 2018]);
  // A premier's vote is not a newer one for president.
  assert.deepEqual(newest("2024: Ana SAMPLE elected as prime minister; 69-0 in parliament"), [null, 2018]);
  assert.deepEqual(newest("2023: Ana SAMPLE elected president; percent of vote - Ana SAMPLE (GL) 60%, Leo EXAMPLE (NU) 40%"), [null, 2023]);
  assert.equal(unreadVote(executive({ "election results": "2023: a sentence" })), null);
});

test("both days of a vote are kept", () => {
  assert.deepEqual(presidentialVoteDates(executive({ "most recent election date": "27 October 2024, with a runoff on 24 November 2024" })), { first: "27 October 2024", runoff: "24 November 2024" });
});

test("a chamber says how its seats are filled only as far as the source does", () => {
  const seats = (text: string) => chambersOf({ "Legislative branch": { "legislature name": { text: "Assembly (Asamblea)" }, "number of seats": { text } } })[0];
  assert.deepEqual([seats("99 (all directly elected)").filled, seats("99 (all directly elected)").direct], ["directly", 99]);
  assert.deepEqual([seats("22 (15 directly elected; 7 appointed)").filled, seats("22 (15 directly elected; 7 appointed)").direct, seats("22 (15 directly elected; 7 appointed)").mix], [null, 15, "15 directly elected; 7 appointed"]);
  assert.deepEqual([seats("7").filled, seats("7").direct, seats("7").name], [null, 0, "Assembly"]);
  assert.equal(chambersOf({ "Legislative branch": { "legislature name": { text: "None" } } }).length, 0);
});
