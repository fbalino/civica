import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(path, "utf8");

test("Compare isolates election availability and discloses date-only semantics", () => {
  const page = read("src/app/compare/page.tsx");
  const component = read("src/components/compare/CompareElections.tsx");

  // Each section is read on its own, so an election outage hides no other
  // section and is never shown as an empty record.
  assert.match(
    read("src/lib/compare/load-comparison.ts"),
    /section\("elections", async \(\) => \{[\s\S]*getQualifiedElections\(\{ jurisdictionIds: ids \}\)/,
  );
  assert.match(page, /status: "temporarily_unavailable"/);
  assert.match(component, /CompareElectionAvailability/);
  assert.match(
    component,
    /No time of day or source timezone is\s+recorded/,
  );
  assert.match(component, /Election records are temporarily unavailable/);
  assert.match(component, /The election record holds/);
  assert.doesNotMatch(component, /e\.election\.electoralSystem/);
});

test("country legislature keeps sparse, outage, result and timing states visible", () => {
  const query = read("src/lib/db/queries-legislature.ts");
  const component = read("src/components/factbook/FactbookLegislature.tsx");

  // When the legislature votes next is read by the rule every page shares.
  assert.match(query, /getElectionOutlook/);
  assert.match(query, /lastElectionResultsStatus/);
  assert.match(query, /systemStatement\s+\? \(past\?\.election\.electoralSystem/);
  assert.match(query, /predicate !== "ipu_last_election"/);
  assert.match(component, /Promise\.allSettled/);
  assert.match(component, /Chamber composition is temporarily unavailable/);
  assert.match(component, /No chamber composition is available/);
  assert.match(component, /No qualified legislative election record/);
  // Why there is none is said by the rule the country page uses, and tested there.
  assert.match(component, /value: "Not on record", note: whyNoNext\(facts\.unsettled, facts\.passedElections\)/);
  assert.match(component, /Not compiled/);
  assert.match(component, /remarkOn\(facts\.nextElections\[0\]\)/);
  assert.match(component, /No time of day or source timezone is\s+recorded/);
});
