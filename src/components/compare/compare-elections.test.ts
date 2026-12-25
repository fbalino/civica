import "@/components/charts/ignore-css";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { QualifiedElection } from "@/lib/db/queries-elections";
import { electionLines, NO_ELECTIONS } from "@/lib/country/elections";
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
  const outlook = electionLines([], { place: "Arvenia", today: "2026-12-25", factbookExpected: [{ office: "executive", name: "Presidential election", date: "2027-07", about: null, how: "indirect", counted: false }] });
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
