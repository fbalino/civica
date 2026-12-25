import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";

/**
 * A page whose `generateStaticParams` returns nothing is rendered on its first
 * visit. `next/link` prefetches a page when its link comes into view, so after
 * a deploy each such link would render a page nobody opened. On 2026-12-25 that
 * nearly tripled the work of eight country pages and the database ran out of memory.
 */
const read = (file: string) => readFileSync(file, "utf8");

/** `/country/`, `/constitution/`, and so on: what comes before the first variable part. */
const ON_DEMAND = [
  ...new Set(
    globSync("src/app/**/page.tsx")
      .filter((file) => /function generateStaticParams\b[^{]*(?:\{[^}]*\}[^{]*)?\{\s*return \[\];/.test(read(file)))
      .map((file) => file.replace(/^src\/app/, "").replace(/\/\([^)]+\)/g, "").split("[")[0]),
  ),
].sort();

/** Functions that write the address of such a page. */
const PATH_WRITERS = ["constitutionReaderPath", "conditionsReleasePath"];

/** Shared parts that draw a link to wherever their caller says, a country more often than not. */
const LINK_TO_ANYWHERE = [
  "src/components/charts/distribution/figure.tsx",
  "src/components/charts/world/MapExplorer.tsx",
  "src/components/charts/world/StateTiles.tsx",
  "src/components/editorial/Button.tsx",
  "src/components/editorial/SegmentedControl.tsx",
];

/**
 * Under Index change control, so they change with its next record. Each links
 * a page to the few countries it is about.
 */
const NOT_YET = ["src/app/compare/page.tsx", "src/app/governance-evidence/[country]/page.tsx"];

const isPrivate = (file: string) => /\/\((admin|coding|coding-auth)\)\//.test(file);
/** Every opening `<Link …>` tag that says nothing about prefetching. */
const plainLinks = (source: string) =>
  [...source.matchAll(/<Link\b(?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*>/g)].map(([tag]) => tag).filter((tag) => !/\bprefetch=/.test(tag));
const leadsOnDemand = (tag: string) =>
  ON_DEMAND.some((prefix) => tag.includes(`\`${prefix}\${`) || new RegExp(`href="${prefix}(?!methodology/)[a-z]`).test(tag)) || PATH_WRITERS.some((name) => tag.includes(`${name}(`));

test("the routes rendered on their first visit are found", () => {
  for (const prefix of ["/country/", "/constitution/", "/organizations/", "/governance-evidence/", "/civica-conditions/releases/"]) {
    assert.ok(ON_DEMAND.includes(prefix), `${prefix} missing from ${ON_DEMAND.join(" ")}`);
  }
});

test("no link in view renders a page that nobody opened", () => {
  const offenders = globSync("src/**/*.tsx")
    .filter((file) => !isPrivate(file) && plainLinks(read(file)).some(leadsOnDemand))
    .sort();
  assert.deepEqual(offenders, NOT_YET, "use IntentLink, or prefetch={false} in a list of many");
});

test("shared parts that link to anywhere do not prefetch what is in view", () => {
  for (const file of LINK_TO_ANYWHERE) assert.deepEqual(plainLinks(read(file)), [], file);
});

test("the tabs of a country wait for the reader", () => {
  const source = read("src/components/country/CountryTabBar.tsx");
  assert.match(source, /<IntentLink href=\{href\}/);
  assert.doesNotMatch(source, /next\/link/);
});
