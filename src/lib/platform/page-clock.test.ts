import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

import { electionOutlook } from "@/lib/country/elections";
import { outlookOf, SLUGS } from "@/lib/elections/__fixtures__/audited-places";
import { readingOn } from "./page-clock";

/** An invented country. No row of the database holds any of these dates. */
const entry = (headings: Record<string, Record<string, string>>) => Object.fromEntries(Object.entries(headings).map(([heading, fields]) => [heading, Object.fromEntries(Object.entries(fields).map(([field, text]) => [field, { text }]))]));
const reading = (government: unknown, today: string, rosterUpdated: string | null = null) =>
  readingOn({ elections: electionOutlook({ place: "Ardenia", rows: [], bodies: [], government, isOwnState: true, today, edition: "2026-01-23" }), government, rosterUpdated }, today);

test("a vote only the Factbook dates changes the country's reading on the day it is due, and on no other", () => {
  const government = entry({ "Executive branch": { "expected date of next election": "January 2027" } });
  assert.equal(reading(government, "2026-12-25"), reading(government, "2027-01-10"));
  assert.notEqual(reading(government, "2027-01-10"), reading(government, "2027-02-01"));
  assert.equal(reading(government, "2027-02-01"), reading(government, "2027-08-01"));
  // A vote known by its year alone turns in the middle of it.
  const year = entry({ "Executive branch": { "expected date of next election": "2027" } });
  assert.equal(reading(year, "2027-01-10"), reading(year, "2027-06-30"));
  assert.notEqual(reading(year, "2027-06-30"), reading(year, "2027-07-01"));
});

test("a term that ends and a cabinet list that turns a year old change it too", () => {
  const regents = entry({ "Executive branch": { "chief of state": "co-chiefs of state Captain Regent Ana SAMPLE and Captain Regent Leo EXAMPLE (for the period 1 October 2026 - 31 March 2027)" } });
  assert.equal(reading(regents, "2027-03-30"), reading(regents, "2027-03-31"));
  assert.notEqual(reading(regents, "2027-03-31"), reading(regents, "2027-04-01"));
  assert.equal(reading({}, "2026-08-25", "2025-08-27"), reading({}, "2026-08-26", "2025-08-27"));
  assert.notEqual(reading({}, "2026-08-26", "2025-08-27"), reading({}, "2026-08-28", "2025-08-27"));
});

test("a night on which nothing passes rebuilds no country", () => {
  const changed = (from: string, to: string) => SLUGS.filter((slug) => { const on = (today: string) => readingOn({ elections: outlookOf(slug, today), government: null, rosterUpdated: null }, today); return on(from) !== on(to); });
  assert.deepEqual(changed("2026-12-25", "2026-12-26"), []);
  const january = changed("2026-12-25", "2027-01-01");
  for (const slug of ["fiji", "south-sudan"]) assert.ok(january.includes(slug), slug);
  assert.ok(january.length < 20, january.join(" "));
});

test("no other part of a country page reads today's date", () => {
  const ROOTS = ["src/app/(reader)/country/[slug]", "src/app/governance-evidence/[country]", "src/components/country", "src/components/factbook", "src/components/almanac", "src/lib/country", "src/lib/almanac"];
  const readers = ROOTS.flatMap((root) => readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file)).map((file) => `${root}/${file}`)).filter((file) => /new Date\(\)|Date\.now\(\)/.test(readFileSync(file, "utf8")));
  assert.deepEqual(readers.sort(), [
    // Votes, terms of office, and the age of the cabinet list: all in `readingOn`.
    "src/app/(reader)/country/[slug]/civica-data/page.tsx",
    "src/app/(reader)/country/[slug]/page.tsx",
    // In the reader's browser, for a conversation.
    "src/components/factbook/CivicaAIDrawer.tsx",
    "src/components/factbook/FactbookLeaders.tsx",
    // On no page of a country.
    "src/components/factbook/FactbookOutcomesGraph.tsx",
  ]);
});
