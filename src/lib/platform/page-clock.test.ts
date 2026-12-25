import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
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

/** Every file of ours the pages of a country are built from, followed from their routes. */
function filesBehind(routes: readonly string[]): string[] {
  const found = new Set<string>();
  const fileAt = (path: string) => [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`, `${path}/index.tsx`].find((each) => /\.tsx?$/.test(each) && existsSync(each));
  const follow = (file: string | undefined) => {
    if (!file || found.has(file)) return;
    found.add(file);
    for (const [, from, lazily] of readFileSync(file, "utf8").matchAll(/^\s*(?:import|export)\s(?!type\b)[^;]*?from\s*"([^"]+)"|import\(\s*"([^"]+)"/gm)) {
      const name = from ?? lazily;
      if (name.startsWith("@/")) follow(fileAt(join("src", name.slice(2))));
      else if (name.startsWith(".")) follow(fileAt(join(dirname(file), name)));
    }
  };
  routes.forEach(follow);
  return [...found].sort();
}

test("whatever reads today's date behind a country page is known, and what the page prints from it is in the reading", () => {
  const COUNTRY = "src/app/(reader)/country/[slug]";
  const files = filesBehind(["src/app/layout.tsx", `${COUNTRY}/layout.tsx`, `${COUNTRY}/page.tsx`, `${COUNTRY}/civica-data/page.tsx`, `${COUNTRY}/constitution/page.tsx`, "src/app/governance-evidence/[country]/page.tsx"]);
  assert.ok(files.length > 300, `only ${files.length} files found`);
  const readers = files.filter((file) => /^(?!\s*(?:\*|\/\/)).*(?:new Date\(\)|Date\.now\(\)|CURRENT_DATE)/m.test(readFileSync(file, "utf8")));
  const PRINTED = [`${COUNTRY}/civica-data/page.tsx`, `${COUNTRY}/page.tsx`, "src/components/factbook/FactbookLeaders.tsx", "src/lib/db/queries-election-outlook.ts", "src/lib/factbook/cabinet-roster.ts"];
  const IN_THE_BROWSER = ["src/components/cite/CiteAccordion.tsx", "src/components/editorial/Popover.tsx", "src/components/factbook/CivicaAIDrawer.tsx", "src/lib/analytics/consent.ts"];
  // Writers, and readers for the API and the world map, which live in a file the page takes something else from.
  const NOT_ON_THE_PAGE = ["src/lib/api/deprecation.ts", "src/lib/db/source-freshness.ts", "src/lib/factbook/reconcile/api.ts", "src/lib/i18n/name-form-store.ts"];
  assert.deepEqual(readers, [...PRINTED, ...IN_THE_BROWSER, ...NOT_ON_THE_PAGE].sort(), "a new reader of today's date: put what the page prints from it in readingOn, then name it here");
});
