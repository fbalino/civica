import "@/components/charts/ignore-css";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { QualifiedElection } from "@/lib/db/queries-elections";
import { electionLines, electionOutlook, NO_ELECTIONS } from "@/lib/country/elections";
import { CompareElections } from "./CompareElections";

const place = (slug: string, name: string) => ({ id: slug, slug, name, iso2: null, iso3: null, color: "var(--series-1)" });
const election = (id: string, bodyId: string, electionName: string, seats: [string, number][]) =>
  ({
    election: { id, electionDate: "2024-10-27", electionType: "legislative", electionName, bodyId, turnoutPercent: null },
    audit: { temporalClass: "historical", evidence: {}, fieldEvidence: {} },
    results: seats.map(([partyName, seatsWon]) => ({ partyName, seatsWon, votesPercent: null, candidateName: null, isWinner: false })),
  }) as unknown as QualifiedElection;

test("each chamber's vote has its own row, and a bar runs to all the seats the vote filled", () => {
  // Read by the rule every page shares; here only its words are looked at.
  const outlook = electionLines([], { place: "Arvenia", today: "2026-12-25", factbookExpected: [{ office: "executive", name: "Presidential election", date: "2027-07", about: null, how: "indirect", counted: false, whole: false }] });
  const markup = renderToStaticMarkup(
    createElement(CompareElections, {
      countries: [
        {
          place: place("arvenia", "Arvenia"),
          chambers: [{ id: "house", chamberType: "lower" }, { id: "senate", chamberType: "upper" }],
          electionAvailability: { status: "available", rows: [election("h", "house", "House election", [["Front", 48], ["National", 29], ["Rest", 23]]), election("s", "senate", "Senate election", [["Front", 15], ["National", 15]])], outlook },
        },
        { place: place("brask", "Brask"), chambers: [{ id: "diet", chamberType: "unicameral" }], electionAvailability: { status: "available", rows: [election("d", "diet", "Diet election", [["Union", 10], ["League", 10]])], outlook: NO_ELECTIONS } },
      ],
    }),
  );
  const row = (kind: string) => markup.match(new RegExp(`<tr data-row="contest-${kind}".*?</tr>`))![0];
  assert.match(row("lower"), /House election.*Diet election/);
  assert.match(row("upper"), /Senate election.*It has no upper chamber on record/);
  // 48 of 100 seats is just under half of the track, not all of it.
  assert.match(row("lower"), /width="48%"/);
  assert.match(row("lower"), /A full bar is the 100 seats in these results/);
  assert.match(markup, /July 2027<\/b>.*Presidential election \(indirect\), expected by the CIA World Factbook.*No date and no estimate/);
  assert.doesNotMatch(markup, /The one before|contest-other|contest-none/);
});

test("a vote without a result keeps its day, and a day known for one office is not lent to another", () => {
  const vote = (id: string, name: string, date: string) => ({ election: { id, electionName: name, electionDate: date, electionType: id === "p" ? "presidential" : "legislative", bodyId: id, turnoutPercent: null }, audit: { temporalClass: "source_dated_upcoming" } }) as unknown as QualifiedElection;
  const outlook = electionLines([vote("p", "2029 presidential election", "2029-10-28")], { place: "Arvenia", today: "2026-12-25", factbookExpected: [{ office: "lower", name: "House election", date: "2029-10", about: null, how: null, counted: false, whole: false }] });
  const markup = renderToStaticMarkup(createElement(CompareElections, { countries: [{ place: place("arvenia", "Arvenia"), chambers: [{ id: "house", chamberType: "lower" }], electionAvailability: { status: "available", rows: [election("h", "house", "House election", [])], outlook } }] }));
  assert.match(markup, /Voted on October 27, 2024\. The election record holds no result by party\./);
  assert.match(markup, /October 28, 2029<\/b>.*?Presidential and House elections, on record, may change; only the month is known for the House election/);
});

test("what the Factbook leaves open stands beside a missing date", () => {
  const vote = { office: "lower", name: "House election", about: null, how: null, counted: false, whole: true } as const;
  const outlook = electionLines([], { place: "Arvenia", today: "2026-12-25", edition: "2026-01-23", factbookExpected: [{ ...vote, date: "2025" }], factbookQuoted: [{ office: "executive", name: "Presidential election", text: "postponed indefinitely" }] });
  const markup = renderToStaticMarkup(createElement(CompareElections, { countries: [{ place: place("arvenia", "Arvenia"), chambers: [], electionAvailability: { status: "available", rows: [], outlook } }, { place: place("brask", "Brask"), chambers: [], electionAvailability: { status: "available", rows: [], outlook: NO_ELECTIONS } }] }));
  assert.match(markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "), /No date and no estimate\. The CIA World Factbook expected the House election in 2025, and no result is on record\. Of the presidential election the CIA World Factbook says: “postponed indefinitely”\. No date and no estimate\. (?!The)/);
});

test("a country without a vote of some kind is not said to have held one", () => {
  const president = { ...election("x", "", "Presidential election", []), election: { id: "x", electionDate: "2024-10-07", electionType: "presidential", electionName: "Presidential election", bodyId: null, turnoutPercent: null } } as unknown as QualifiedElection;
  const compared = (slug: string, rows: QualifiedElection[]) => ({ place: place(slug, slug), chambers: [{ id: "house", chamberType: "lower" }], electionAvailability: { status: "available" as const, rows, outlook: NO_ELECTIONS } });
  const markup = renderToStaticMarkup(createElement(CompareElections, { countries: [compared("arvenia", [election("h", "house", "House election", []), president]), compared("brask", [])] }));
  assert.match(markup, /The election record holds no vote of this kind\./);
  // No winner of a presidency is on record anywhere: a row of absences says nothing.
  assert.doesNotMatch(markup, /contest-presidency/);
});

test("members who were appointed were not voted on, and an indirect vote says so", () => {
  const rows = [election("h", "house", "House election", []), election("s", "senate", "Senate election", [])];
  const chambers = [{ id: "house", chamberType: "lower" }, { id: "senate", chamberType: "upper" }];
  const outlook = electionOutlook({ place: "Arvenia", rows, bodies: chambers.map((chamber) => ({ ...chamber, name: chamber.id === "house" ? "House" : "Senate" })), isOwnState: true, today: "2026-12-25", edition: "2026-01-23", government: { "Legislative branch - lower chamber": { "chamber name": { text: "House" }, "number of seats": { text: "550 (all appointed)" } }, "Legislative branch - upper chamber": { "chamber name": { text: "Senate" }, "number of seats": { text: "100 (all indirectly elected)" } } } });
  const markup = renderToStaticMarkup(createElement(CompareElections, { countries: [{ place: place("arvenia", "Arvenia"), chambers, electionAvailability: { status: "available", rows, outlook } }] }));
  assert.match(markup, /Its members were appointed on October 27, 2024\. Nobody voted\./);
  assert.match(markup, /Voted on October 27, 2024 \(indirect\)\. The election record holds no result by party\./);
});
