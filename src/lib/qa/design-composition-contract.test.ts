/**
 * Design-system composition guard.
 *
 * Token scanning cannot detect a hand-built page heading, a second page width,
 * CSS multi-column reading-order drift, or a row header that sits above the table
 * hover surface. These source-level contracts keep those known failure modes
 * mechanical while visual baselines remain an explicit human-review gate.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

function source(path: string): string {
  return readFileSync(path, "utf8");
}

test("one page width and one margin line every shell up", () => {
  const tokens = source("src/app/styles/tokens.css");
  const shells = source("src/app/styles/shells.css");
  const chrome = source("src/app/styles/chrome.css");
  const country = source("src/app/styles/routes/country.css");
  const civicaData = source("src/app/styles/routes/civica-data.css");

  assert.match(tokens, /--page:\s*90rem;/);
  const onTheGrid: [css: string, selector: string][] = [
    [shells, ".methodology-layout"],
    [shells, ".page-header"],
    [shells, ".section-nav__track"],
    [chrome, ".site-header__bar"],
    [chrome, ".site-footer__inner"],
    [country, ".masthead"],
    [country, ".factbook-body"],
    [civicaData, ".civica-data-body"],
  ];
  for (const [css, selector] of onTheGrid) {
    const rule = new RegExp(`${selector.replaceAll(".", "\\.")} \\{([^}]*max-width[^}]*)\\}`).exec(css)?.[1] ?? "";
    assert.match(rule, /max-width:\s*var\(--page\)/, `${selector} takes the page width`);
    assert.match(rule, /padding[^;]*var\(--margin\)/, `${selector} takes the page margin`);
  }

  for (const css of [country, civicaData]) {
    assert.match(css, /grid-template-columns:\s*var\(--rail\)\s*minmax\(0,\s*1fr\)/, "country tabs share one rail");
    assert.match(
      css,
      /@media \(max-width: 1200px\)[\s\S]*grid-template-columns:\s*var\(--rail-compact\)\s*minmax\(0,\s*1fr\)/,
      "country tabs share the compact rail",
    );
  }
});

test("pages open with PageHeader, and art appears only on a plate", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => [file, source(`src/${file}`)] as const);
  assert.ok(files.filter(([, text]) => /<PageHeader\b/.test(text)).length >= 12);

  // Every use of the drawn art goes through the component that discloses it.
  const disclosed = new Set(["components/Plate.tsx", "components/ThemedDecorativeImage.tsx", "components/home/CountryCard.tsx", "components/home/HomeGrid.tsx"]);
  const elsewhere = files.filter(([file, text]) => /<ThemedDecorativeImage\b/.test(text) && !disclosed.has(file)).map(([file]) => file);
  assert.deepEqual(elsewhere, []);
  assert.match(source("src/components/factbook/FactbookHeaderStrip.tsx"), /<Plate\b/);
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
