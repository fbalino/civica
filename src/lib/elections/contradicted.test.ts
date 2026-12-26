import assert from "node:assert/strict";
import test from "node:test";

import { howPresidentIsChosen } from "@/lib/country/factbook-elections";
import { chambersOf, isUnelected } from "@/lib/country/factbook-government";
import type { QualifiedElection } from "@/lib/db/queries-elections";
import { countryRows, EDITION, keptRows, outlookOf, PLACES, SLUGS } from "./__fixtures__/audited-places";
import { contradictedVotes } from "./contradicted";
import { buildElectionsPageModel } from "./page-model";
import { VOTES_IN_BODIES } from "./votes-in-bodies";

const TODAY = "2026-12-25";
const contradictedIn = (slug: string, rows = countryRows(slug)) => {
  const out = contradictedVotes(rows, PLACES[slug].government, EDITION);
  return rows.filter(({ election }) => out.has(election.id));
};
const presidents = (slug: string, rows = keptRows(slug)) => outlookOf(slug, TODAY, { rows }).held.filter(({ office }) => office === "executive");

test("the votes left out are the ones the Factbook contradicts and nothing else supports", () => {
  const left = SLUGS.flatMap((slug) => contradictedIn(slug).map(({ election, audit }) => `${slug} ${audit.normalizedType} ${election.electionDate}`));
  assert.deepEqual(left, [
    // Its presidents serve seven years, and the last vote was in 2020.
    "burundi presidential 2025-05-31",
    // The day a council took the place of the assembly elected on November 23, 2025.
    "guinea-bissau legislative 2025-12-12",
    // A vote that was announced and put off.
    "mali presidential 2024-02-04",
    "the-dominican presidential 2024-05-31",
    // The day the candidates were nominated.
    "turkey presidential 2023-03-22",
  ]);
});

test("in place of a day left out the Factbook's stands, or the vote before", () => {
  const latest = (slug: string) => { const [{ date, source }] = presidents(slug); return [date, source]; };
  assert.deepEqual(["the-dominican", "turkey", "mali", "burundi"].map(latest), [["2024-05-19", "cia_factbook"], ["2023-05-14", "wikidata"], ["2018-07-29", "wikidata"], ["2020-05-20", "wikidata"]]);
});

test("a first ballot, a vote inside a parliament, and a vote with a turnout stand beside another day of the Factbook's", () => {
  const days = (slug: string) => presidents(slug).map(({ date }) => date);
  for (const [slug, date] of [["greece", "2025-01-25"], ["vanuatu", "2022-07-21"], ["ethiopia", "2024-10-07"], ["south-africa", "2024-06-14"], ["albania", "2022-05-16"], ["haiti", "2016-02-14"], ["moldova", "2024-10-20"]]) assert.ok(days(slug).includes(date), slug);
  const turkey = countryRows("turkey").map((row) => (row.election.electionDate === "2023-03-22" ? { ...row, election: { ...row.election, turnoutPercent: 70 } } : row)) as QualifiedElection[];
  assert.deepEqual(contradictedIn("turkey", turkey), []);
});

test("Madagascar: two sources that date one vote on two days are both told, and a runoff is no second day", () => {
  const also = (slug: string, date: string) => presidents(slug).find((line) => line.date === date)?.also?.date ?? null;
  assert.equal(also("madagascar", "2023-12-20"), "2023-11-16");
  assert.deepEqual([also("romania", "2025-05-04"), also("bolivia", "2025-10-19"), also("greece", "2025-01-25")], [null, null, null]);
});

test("Togo: the parliament chose the president of 2025, and the voters the ones before", () => {
  assert.equal(howPresidentIsChosen(PLACES.togo.government), "indirect");
  const rows = countryRows("togo").map((row) => ({ ...row, election: { ...row.election, turnoutPercent: null } })) as QualifiedElection[];
  const how = Object.fromEntries(presidents("togo", rows).map((line) => [line.date.slice(0, 4), line.how]));
  // Without any turnout: the Factbook counts the votes of 2020 and 2015 in shares.
  assert.deepEqual(how, { 2025: "indirect", 2020: null, 2015: null });
  // A vice president the president appoints says nothing of how the president is chosen.
  assert.ok(["the-gambia", "kiribati", "yemen"].every((slug) => howPresidentIsChosen(PLACES[slug].government) === null));
});

test("a vote is told by the rule of its own day", () => {
  const how = (slug: string) => presidents(slug).filter(({ source }) => source === "wikidata").map(({ date, how: by }) => [date, by]);
  // The Factbook gives Burma's rule as the one before the takeover of 2021.
  assert.deepEqual(how("burma"), [["2018-03-28", "indirect"], ["2016-03-15", "indirect"]]);
  assert.equal(howPresidentIsChosen(PLACES.burma.government, "2025-12-28"), null);
  // Georgia's voters last chose a president in 2018.
  assert.deepEqual(how("georgia"), [["2024-12-14", "indirect"], ["2018-10-28", null]]);
});

test("a chamber the voters do not fill has no missing turnout", () => {
  const past = (slug: string) => buildElectionsPageModel(keptRows(slug), { outlooks: [outlookOf(slug, TODAY)], today: TODAY }).past;
  const of = (slug: string, date: string) => { const { indirect, appointed, unelected } = past(slug).find((vote) => vote.date === date)!; return { indirect, appointed, unelected }; };
  const INDIRECT = { indirect: true, appointed: undefined, unelected: undefined };
  for (const { slug, date } of VOTES_IN_BODIES) assert.deepEqual(of(slug, date), INDIRECT, slug);
  // The Factbook's entry names the Assembly and describes the council filled that day. The Assembly is elected by the voters.
  assert.deepEqual([of("turkmenistan", "2021-03-28"), of("turkmenistan", "2023-03-26").indirect], [INDIRECT, undefined]);
  assert.equal(outlookOf("turkmenistan", TODAY).ahead.find(({ office }) => office === "lower")?.how, null);
  // Eleven seats of Lesotho's Senate are appointed, and of the others the source names none as elected.
  assert.deepEqual(of("lesotho", "2022-11-02"), { indirect: undefined, appointed: true, unelected: true });
  assert.deepEqual(SLUGS.filter((slug) => chambersOf(PLACES[slug].government).some(isUnelected)), ["lesotho"]);
});

test("the checked list holds nothing a line of the Factbook settles, and every entry has a page behind it", () => {
  assert.ok(VOTES_IN_BODIES.length <= 5 && VOTES_IN_BODIES.every(({ source, by }) => source.startsWith("https://") && by));
  for (const { slug, office, date } of VOTES_IN_BODIES.filter(({ office: which }) => which === "executive")) assert.equal(howPresidentIsChosen(PLACES[slug].government, date), null, `${slug} ${office}`);
});
