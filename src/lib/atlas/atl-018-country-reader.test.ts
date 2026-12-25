import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(path, "utf8");

test("Civica Data keeps every documented module visible", () => {
  const page = read("src/app/(reader)/country/[slug]/civica-data/page.tsx");

  assert.match(page, /const visibleSections = SECTION_PLAN;/);
  assert.doesNotMatch(page, /SECTION_PLAN\.filter\(/);
  assert.match(page, /captureAtlasSurfaceQuery\(/);
  for (const id of [
    "evidence-coverage",
    "governance-evidence",
    "longitudinal",
    "conditions",
    "government",
    "legislature",
    "leaders",
    "bills",
    "organizations",
    "rankings",
  ]) {
    assert.match(page, new RegExp(`id: "${id}"`), id);
  }
});

test("country-reader route modules preserve an outage separately from empty data", () => {
  const home = read("src/components/home/HomeGrid.tsx");
  const factbook = read("src/app/(reader)/country/[slug]/page.tsx");
  const constitution = read(
    "src/app/(reader)/country/[slug]/constitution/page.tsx",
  );
  const leaders = read("src/components/factbook/FactbookLeaders.tsx");
  const bills = read("src/components/factbook/FactbookBills.tsx");
  const organizations = read(
    "src/components/factbook/FactbookOrganizations.tsx",
  );
  const rankings = read("src/components/scores/ScoresAndRankings.tsx");
  const parties = read("src/app/parties/page.tsx");
  const rankingsPage = read("src/app/rankings/page.tsx");
  const atlas = read("src/components/atlas/AtlasStandaloneClient.tsx");
  const compare = read("src/app/compare/page.tsx");

  assert.match(home, /catalogAvailable = false/);
  assert.match(home, /zero-country atlas/);
  assert.match(factbook, /sectionsResult\.status === "unavailable"/);
  // Which subjects are missing is worked out in src/lib/almanac/build.ts and tested there.
  assert.match(read("src/components/almanac/Almanac.tsx"), /The Factbook prints nothing for \{place\} under/);
  assert.match(constitution, /throwOnError: true/);
  assert.match(constitution, /Temporarily unavailable/);
  for (const component of [leaders, bills, organizations, rankings]) {
    assert.match(component, /temporarily unavailable/);
    assert.match(component, /Notice tone="warning"/);
  }
  assert.match(parties, /captureAtlasSurfaceQuery\(\s*async \(\) => \{\s*const data = await getPartiesForBrowser\(\);\s*return \{ model: buildPartyBrowserModel\(data\)/);
  assert.match(parties, /partyBrowserResult\.status === "unavailable"/);
  assert.match(rankingsPage, /rankingsResult\.status === "unavailable"/);
  assert.match(atlas, /No country records are available for the map right now/);
  assert.match(compare, /countriesResult\.status === "unavailable"/);
  assert.match(compare, /unavailableSections\.length > 0/);
  assert.match(compare, /This does not mean the selected countries have no records/);
});
