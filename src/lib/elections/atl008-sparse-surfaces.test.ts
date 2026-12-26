import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(path, "utf8");

test("Compare isolates election availability and discloses date-only semantics", () => {
  const page = read("src/app/compare/page.tsx");
  const component = read("src/components/compare/CompareElections.tsx");

  // Each section is read on its own, so an election outage hides no other
  // section and is never shown as an empty record.
  const loader = read("src/lib/compare/load-comparison.ts");
  assert.match(loader, /electionRowsPromise = getQualifiedElections\(\{ jurisdictionIds: ids \}\)/);
  assert.match(loader, /section\("elections", async \(\) => \{\s*const \[rows, outlooks\] = await Promise\.all\(\[electionRowsPromise, outlooksPromise\]\)/);
  assert.match(loader, /electionRowsPromise\.catch\(/);
  assert.match(page, /status: "temporarily_unavailable"/);
  assert.match(component, /CompareElectionAvailability/);
  assert.match(
    component,
    /calendar days, with no time or time zone/,
  );
  assert.match(component, /Election data is temporarily unavailable/);
  assert.match(component, /in Civica’s data/);
  assert.doesNotMatch(component, /e\.election\.electoralSystem/);
});

test("a country's legislature and elections keep sparse, outage, result and timing states visible", () => {
  const query = read("src/lib/db/queries-legislature.ts");
  const parts = "src/app/(reader)/country/[slug]";
  const page = read(`${parts}/page.tsx`);
  const legislature = read(`${parts}/_sections/legislature.tsx`);
  const elections = read(`${parts}/_sections/elections.tsx`);

  // When the legislature votes next is read by the rule every page shares.
  assert.match(query, /getElectionOutlook/);
  assert.match(query, /lastElectionResultsStatus/);
  assert.match(query, /systemStatement\s+\? systemOfVote\(past\?\.election\.electoralSystem/);
  assert.match(query, /predicate !== "ipu_last_election"/);
  // An outage is told apart from an empty record.
  assert.match(page, /legislatureResult, contextResult, electionsResult, historyResult, intervalsResult\]\.some\(\(\{ status \}\) => status === "unavailable"\)/);
  assert.match(page, /could not be read just now/);
  assert.match(legislature, /No source on record names a legislature/);
  assert.match(legislature, /lastElectionResultsStatus === "compiled"/);
  assert.match(elections, /No source on record dates an election/);
  assert.match(elections, /remarkOn\(day\[0\]\)/);
  assert.match(elections, /No date here is an official timetable, and none has a time of day/);
});
