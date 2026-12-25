import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { electionOutlook, NO_ELECTIONS, type CountryElections, type OutlookInput } from "@/lib/country/elections";
import { presidentialVoteDates, presidentialVotes, unreadVote } from "@/lib/country/factbook-government";
import { electionsSection } from "./elections";
import { countryNotes } from "./notes";
import { openingAnswers, type OpeningInput } from "./opening";

/** Invented countries, written the way the CIA World Factbook writes. */
const entry = (headings: Record<string, Record<string, string>>) => Object.fromEntries(Object.entries(headings).map(([heading, fields]) => [heading, Object.fromEntries(Object.entries(fields).map(([field, text]) => [field, { text }]))]));
const PARLIAMENT = { "legislature name": "Parliament (Parlamento)", "number of seats": "31 (directly elected)", "scope of elections": "full renewal" };

const words = (node: React.ReactNode) =>
  renderToStaticMarkup(createElement(Fragment, null, node))
    .replace(/<sup.*?<\/sup>/g, "")
    .replace(/<style.*?<\/style>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .replace(/ ([.,;])/g, "$1");
const notes = () => countryNotes({ readOn: () => "2026-01-23", regimeEdition: null, rosterDate: null, spans: {}, lastVote: null, figures: [] });
const outlook = (government: unknown, { today = "2026-12-25", rows = [] }: { today?: string; rows?: OutlookInput["rows"] } = {}) =>
  electionOutlook({ place: "Ardenia", rows, bodies: [], government, isOwnState: true, today, edition: "2026-01-23" });
const opening = (elections: CountryElections, more: Partial<OpeningInput> = {}) =>
  words(openingAnswers({ head: null, state: null, lapsed: null, authority: null, chambers: [], seatSources: [], legislature: "Parliament", allAppointed: false, partyList: null, seatsInWords: null, elections, ...more }, notes().cite)).replace(/^.*Next election/, "Next election");
const section = (government: unknown, elections = outlook(government)) =>
  words(electionsSection({ name: "Ardenia", appointed: null, chambers: [], votes: presidentialVotes(government), unread: unreadVote(government), dates: presidentialVoteDates(government), elections }, notes().cite));

test("a vote postponed many times is dated by the last word on it, also where all members of parliament are appointed", () => {
  const government = entry({
    "Executive branch": { "most recent election date": "11-15 April 2010", "expected date of next election": "scheduled for 2015 but has been postponed multiple times, currently to be held in December 2026", "election/appointment process": "president directly elected by simple-majority popular vote for a 4-year term" },
    "Legislative branch": { ...PARLIAMENT, "number of seats": "550 (all appointed)", "expected date of next election": "December 2026" },
  });
  const said = (today: string) => opening(outlook(government, { today }), { allAppointed: true });
  assert.match(said("2026-12-25"), /December 2026 Presidential election\. The CIA World Factbook expects it then/);
  // Once the month is over, the vote is due. It never turns into "no national election on record".
  assert.match(said("2027-01-02"), /No later date on record The Parliament is appointed\. Due already, with no result on record: presidential election, December 2026/);
  // The day the next members are appointed is no election.
  assert.doesNotMatch(said("2026-12-25"), /Parliament election/);
});

test("a date line that cannot be read is quoted, and never becomes nothing on record", () => {
  const government = entry({
    "Executive branch": { "most recent election date": "31 March 2019", "expected date of next election": "scheduled for March/April 2024, but not held because Ardenia is under martial law", "election/appointment process": "president directly elected by absolute-majority popular vote" },
    "Legislative branch": { ...PARLIAMENT, "most recent election date": "7/21/2019", "expected date of next election": "May 2025" },
  });
  const text = opening(outlook(government));
  assert.match(text, /No later date on record The last one on record: Parliament election, July 21, 2019\./);
  assert.match(text, /The CIA World Factbook expected the Parliament election in May 2025, and no result is on record\./);
  assert.match(text, /Of the presidential election the CIA World Factbook says: “scheduled for March\/April 2024, but not held because Ardenia is under martial law”\./);
  const table = section(government);
  assert.match(table, /May 2025 Parliament election, expected by the CIA World Factbook, no result on record Not on record\. Nobody on record says whether this vote was held/);
  assert.match(table, /says: “scheduled for March\/April 2024/);
  assert.doesNotMatch(table, /To come/);
  // Nothing but the words: they stand where the section would call itself empty.
  const only = entry({ "Executive branch": { "expected date of next election": "no new date has been set for elections" } });
  assert.match(section(only), /says: “no new date has been set for elections”/);
  assert.match(opening(outlook(only)), /No date on record Of the vote for the executive the CIA World Factbook says/);
});

test("of a year alone nobody says that the day has passed", () => {
  const government = entry({ "Executive branch": { "expected date of next election": "2027", "election/appointment process": "president indirectly elected by Parliament" } });
  const text = opening(outlook(government, { today: "2027-07-01" }));
  assert.match(text, /Due in 2027, with no result on record yet: presidential election \(indirect\)\./);
  assert.doesNotMatch(text, /already|passed/);
});

test("a country without any date says so, and one whose members are all appointed says that", () => {
  assert.match(opening(NO_ELECTIONS), /No date on record/);
  assert.match(opening(NO_ELECTIONS, { allAppointed: true }), /No national election on record The Parliament is appointed\./);
});

const results = (text: string, date?: string) => entry({ "Executive branch": { "election results": text, ...(date ? { "most recent election date": date } : {}) } });
const OLDER = "2018: Leo EXAMPLE elected president; percent of vote - Leo EXAMPLE (NU) 60%, Tom THIRD (X) 40%";

test("a newer result that cannot be read stands in the source's words, and the older one is folded under it", () => {
  const government = results(`2023: Ana SAMPLES elected president in second round; percent of vote in first round - Ana SAMPLES (GL) 40%, Leo EXAMPLE (NU) 35%, other 25%; percent of vote in second round - Ana SAMPLE 52%, Leo EXAMPLE 48% ${OLDER}`, "5 February 2023");
  const text = section(government);
  assert.match(text, /^ ?Elections.*?2023: the result in the Factbook’s words.*?“Ana SAMPLES elected president in second round;.*?48%”.*?2018: Example won 60\.0%/);
});

test("a newer vote on record than the last result says so before the older result", () => {
  const row = { election: { id: "new", electionName: "2026 Ardenian presidential election", electionDate: "2026-04-12", electionType: "presidential", turnoutPercent: null }, audit: { temporalClass: "historical", evidence: { sourceId: "wikidata" } } } as unknown as OutlookInput["rows"][number];
  const read = (text: string, date: string) => { const government = results(text, date); return section(government, outlook(government, { rows: [row] })); };
  assert.match(read(OLDER, "3 June 2018"), /The last vote on record is the presidential election of April 12, 2026\. Civica holds no result of it, and shows the one of 2018\..*?2018: Example won/);
  // The source files a result under one year and dates the vote in the next.
  assert.match(read(OLDER.replace("2018", "2025"), "12 April 2026"), /gives this result under 2025 and dates the vote April 12, 2026\./);
  assert.doesNotMatch(read(OLDER.replace("2018", "2026"), "12 April 2026"), /last vote on record|gives this result under/);
});
