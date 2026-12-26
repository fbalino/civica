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
  const band = source("src/components/country/country-band.css");
  const masthead = source("src/components/country/country-masthead.css");

  assert.match(tokens, /--page:\s*90rem;/);
  const onTheGrid: [css: string, selector: string][] = [
    [shells, ".methodology-layout"],
    [shells, ".page-header"],
    [shells, ".section-nav__track"],
    [chrome, ".site-header__bar"],
    [chrome, ".site-footer__inner"],
    [band, ".country-band__top"],
    [band, ".country-band__name"],
    [masthead, ".masthead__text"],
  ];
  for (const [css, selector] of onTheGrid) {
    const rule = new RegExp(`${selector.replaceAll(".", "\\.")} \\{([^}]*max-width[^}]*)\\}`).exec(css)?.[1] ?? "";
    assert.match(rule, /max-width:\s*var\(--page\)/, `${selector} takes the page width`);
    assert.match(rule, /padding[^;]*var\(--margin\)/, `${selector} takes the page margin`);
  }

  const constitution = source("src/app/styles/routes/constitution.css");
  assert.match(constitution, /grid-template-columns:\s*var\(--rail\)\s*minmax\(0,\s*1fr\)/, "the contents of a text take the shared rail");
  assert.match(
    constitution,
    /@media \(max-width: 1200px\)[\s\S]*grid-template-columns:\s*var\(--rail-compact\)\s*minmax\(0,\s*1fr\)/,
    "and its compact width on a narrower page",
  );
});

test("pages open with PageHeader, and art appears only on a plate", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => [file, source(`src/${file}`)] as const);
  assert.ok(files.filter(([, text]) => /<PageHeader\b/.test(text)).length >= 12);

  // Every use of the drawn art goes through the one component that discloses it. No page is excused.
  const disclosed = new Set(["components/Plate.tsx", "components/ThemedDecorativeImage.tsx"]);
  const elsewhere = files.filter(([file, text]) => /<ThemedDecorativeImage\b/.test(text) && !disclosed.has(file)).map(([file]) => file);
  assert.deepEqual(elsewhere, []);
  // A country's header is drawn from data and shows no picture.
  assert.doesNotMatch(source("src/components/factbook/FactbookHeaderStrip.tsx"), /<(?:Plate|img)\b|\/engravings\//);
});

test("country directory is sequential and does not use CSS multi-column flow", () => {
  const component = source("src/components/country/CountryDirectory.tsx");
  const directory = source("src/components/country/country-directory.css");

  assert.match(component, /className="country-directory__entries"/);
  assert.doesNotMatch(
    directory,
    /\.country-directory\s*\{[^}]*column-count:/,
  );
  assert.match(
    directory,
    /\.country-directory__entries\s*\{[^}]*display:\s*grid/,
  );
});

test("a table is always the shared one, never wrapped twice", () => {
  const styles = source("src/app/styles/data.css");
  assert.match(styles, /\.data-table :is\(th, td\)\s*\{[^}]*text-align:\s*start/);
  assert.match(styles, /\.data-table tbody tr:hover\s*\{[^}]*--row-ground/);
  assert.doesNotMatch(source("src/components/governance-change/GovernanceChangeExplorer.tsx"), /<TableScroll[^>]*>\s*<(?:Data)?Table/);
});
