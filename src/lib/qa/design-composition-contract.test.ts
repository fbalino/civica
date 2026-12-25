/**
 * Design-system composition guard.
 *
 * Token scanning cannot detect a hand-built hero, a fifth page width, CSS
 * multi-column reading-order drift, or a row header that sits above the table
 * hover surface. These source-level contracts keep those known failure modes
 * mechanical while visual baselines remain an explicit human-review gate.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function source(path: string): string {
  return readFileSync(path, "utf8");
}

test("four canonical outer widths and named structural tracks drive layouts", () => {
  const tokens = source("src/app/styles/tokens.css");
  const shells = source("src/app/styles/shells.css");
  const constitution = source("src/app/styles/routes/constitution.css");
  const article = source("src/app/styles/routes/record-article.css");
  const country = source("src/app/styles/routes/country.css");
  const civicaData = source("src/app/styles/routes/civica-data.css");

  const expectedOuterWidths = [
    ["--width-text", "760px"],
    ["--page", "960px"],
    ["--page", "1200px"],
    ["--page", "1280px"],
  ] as const;
  const declaredOuterWidthTokens = [
    ...tokens.matchAll(
      /^\s*(--width-(?:page-[a-z-]+|reference-content))\s*:/gm,
    ),
  ].map((match) => match[1]);
  assert.deepEqual(
    declaredOuterWidthTokens.sort(),
    expectedOuterWidths.map(([token]) => token).sort(),
    "outer page widths must remain the exact four canonical roles",
  );
  for (const [token, value] of expectedOuterWidths) {
    assert.match(
      tokens,
      new RegExp(`${token}:\\s*${value};`),
      `${token} must retain its canonical value`,
    );
  }

  for (const token of [
    "--page",
    "--rail",
    "--width-text",
    "--rail-compact",
    "--rail",
    "--context",
    "--rail",
    "--context",
    "--rail-compact",
    "--width-text",
  ]) {
    assert.match(tokens, new RegExp(`${token}:`), `${token} is not defined`);
  }

  assert.match(
    shells,
    /\.editorial-page\s*\{[^}]*max-width:\s*var\(--width-text\)/,
  );
  assert.match(
    shells,
    /\.editorial-page--wide\s*\{[^}]*max-width:\s*var\(--page\)/,
  );
  assert.match(
    shells,
    /\.editorial-page--full\s*\{[^}]*max-width:\s*var\(--page\)/,
  );
  assert.match(
    shells,
    /\.editorial-page--reference\s*\{[^}]*max-width:\s*var\(--page\)/,
  );
  assert.match(
    shells,
    /\.methodology-layout\s*\{[^}]*grid-template-columns:\s*var\(--rail\)/,
  );
  assert.match(
    shells,
    /\.methodology-content\s*\{[^}]*max-width:\s*var\(--width-text\)/,
  );
  assert.match(
    constitution,
    /\.constitution-explorer\s*\{[^}]*var\(--context\)/,
  );
  assert.match(
    constitution,
    /\.constitution-reader-layout\s*\{[^}]*var\(--rail\)/,
  );
  assert.match(
    article,
    /\.post-body-grid\s*\{[^}]*var\(--rail-compact\)[^}]*var\(--width-text\)/,
  );

  for (const css of [country, civicaData]) {
    assert.match(
      css,
      /grid-template-columns:\s*var\(--rail\)\s*minmax\(0,\s*1fr\)/,
      "country tabs must share the country navigation track",
    );
    assert.match(
      css,
      /@media \(max-width: 1200px\)[\s\S]*grid-template-columns:\s*var\(--rail-compact\)\s*minmax\(0,\s*1fr\)/,
      "country tabs must share the compact tablet navigation track",
    );
  }
  assert.match(country, /var\(--context\)/);
});

test("country landing composes PageHero and keeps its approved centered variant", () => {
  const almanac = source("src/components/factbook/FactbookAlmanac.tsx");
  const shells = source("src/app/styles/shells.css");

  assert.match(almanac, /import \{ PageHero \}/);
  assert.match(almanac, /<PageHero[\s\S]*className="factbook-landing-hero--centered"/);
  assert.doesNotMatch(almanac, /<section[^>]+factbook-landing-hero/);
  assert.match(
    shells,
    /\.factbook-landing-hero--centered \.factbook-hero-inner\s*\{[^}]*text-align:\s*center/,
  );
});

test("country directory is sequential and does not use CSS multi-column flow", () => {
  const component = source("src/components/country/CountryDirectory.tsx");
  const directory = source("src/components/country/country-directory.css");

  assert.match(component, /className="country-directory__entries"/);
  assert.match(component, /className="country-directory__status-separator"/);
  assert.doesNotMatch(
    directory,
    /\.country-directory\s*\{[^}]*column-count:/,
  );
  assert.match(
    directory,
    /\.country-directory__entries\s*\{[^}]*display:\s*grid/,
  );
});

test("DataTable row headers share cell alignment, borders, and hover surface", () => {
  const primitives = source("src/app/styles/primitives.css");
  const governancePage = source(
    "src/components/governance-change/GovernanceChangeExplorer.tsx",
  );

  assert.match(
    primitives,
    /\.editorial-data-table tbody > tr > :is\(th, td\)/,
  );
  assert.match(
    primitives,
    /\.editorial-data-table tbody > tr > th\[scope="row"\]\s*\{[^}]*text-align:\s*left/,
  );
  assert.match(
    primitives,
    /\.editorial-data-table tbody tr:hover > :is\(th, td\)/,
  );
  assert.doesNotMatch(
    governancePage,
    /<(?:div className="editorial-table-scroll"|TableScroll)[^>]*>\s*<DataTable/,
  );
});
