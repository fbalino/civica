/**
 * Every control and every way of showing data exists once. This reads the
 * source for the elements a page would need to build one of its own, and
 * checks that each shared component is on /design-system.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import ts from "typescript";

const ROOT = process.cwd();
const EDITORIAL = "src/components/editorial";
const REGISTRY = "src/app/design-system/registry";

const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");
const list = (directory: string): string[] =>
  readdirSync(path.join(ROOT, directory), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".tsx"))
    .map((entry) => path.relative(ROOT, path.join(entry.parentPath, entry.name)));

/** What to use for each element a page may not write itself. */
const INSTEAD: Readonly<Record<string, string>> = {
  select: "Select",
  textarea: "TextArea",
  "input checkbox": "Checkbox",
  "input radio": "Radio or SegmentedControl",
  table: "DataTable or Table",
  details: "Disclosure",
  dialog: "Sheet",
  "role dialog": "Popover or Sheet",
  "role tablist": "Tabs",
  "role listbox": "Select, MultiSelect, or CountrySearchCombobox",
  btn: "Button",
};

/** Kept on purpose. Each needs its reason. */
const ALLOWED: Readonly<Record<string, string>> = {
  "src/components/CountrySearchCombobox.tsx: role listbox": "It is the combobox.",
  "src/components/constitution/ConstitutionTopicPicker.tsx: role listbox": "Results that stay in the page, in place of the list of topics.",
  "src/components/MobileNav.tsx: details": "Groups of the phone menu, styled with the menu.",
  "src/components/analytics/CookieConsentBanner.tsx: role dialog": "A bar that stays until the reader answers and never takes the focus.",
  "src/components/sources/SourceComparison.tsx: details": "A row of the comparison table that opens in place.",
  "src/components/sources/SourceCardBody.tsx: details": "The full trace inside a source card, fetched when opened.",
  "src/components/almanac/AlmanacRow.tsx: table": "The Factbook's own small tables, inside a row of the almanac.",
  "src/components/charts/inline/AgeBars.tsx: table": "A drawing whose cells are its bars.",
  "src/components/outcomes/MetricStripPlot.tsx: table": "The unseen equivalent of a research chart no route renders.",
  "src/components/outcomes/CountryOutcomeBars.tsx: table": "The unseen equivalent of a research chart no route renders.",
};

function handMade(file: string): string[] {
  const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText();
      const attribute = (name: string) => {
        const match = node.attributes.properties.find((entry) => ts.isJsxAttribute(entry) && entry.name.getText() === name);
        return match && ts.isJsxAttribute(match) ? (match.initializer?.getText() ?? "") : "";
      };
      const type = attribute("type").replaceAll('"', "");
      const role = attribute("role").replaceAll('"', "");
      if (tag in INSTEAD) found.add(tag);
      if (tag === "input" && `input ${type}` in INSTEAD) found.add(`input ${type}`);
      if (`role ${role}` in INSTEAD) found.add(`role ${role}`);
      if (/["'`\s]btn["'`\s]/.test(attribute("className"))) found.add("btn");
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...found].map((element) => `${file}: ${element}`);
}

test("no page builds its own control, table, dialog, or tabs", () => {
  const found = [...list("src/app"), ...list("src/components")].filter((file) => !file.startsWith(`${EDITORIAL}/`)).flatMap(handMade);
  const surprises = found.filter((entry) => !(entry in ALLOWED));
  assert.deepEqual(surprises.map((entry) => `${entry} (use ${INSTEAD[entry.split(": ")[1]]})`), []);
  assert.deepEqual(Object.keys(ALLOWED).filter((entry) => !found.includes(entry)), [], "allowed, but no longer there");
});

/** Parts of another component, or page shells shown elsewhere on /design-system. */
const NOT_ENTRIES = new Set([
  "SortableTable",
  "TableMarkup",
  "TableScroll",
  "Breadcrumbs",
  "SmartBreadcrumbs",
  "EditorialPage",
  "MethodologyLayout",
  "ReaderSidebar",
  "SectionHeader",
]);

test("every shared component is on /design-system, with the file it is really in", () => {
  const registry = readdirSync(path.join(ROOT, REGISTRY))
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => read(`${REGISTRY}/${file}`))
    .join("\n");
  const entries = new Map([...registry.matchAll(/name: "([^"]+)",\s*file: "([^"]+)"/g)].map((match) => [match[1], match[2]]));
  const missing = list(EDITORIAL).flatMap((file) =>
    [...read(file).matchAll(/^export (?:async )?function ([A-Z]\w*)/gm)]
      .map((match) => match[1])
      .filter((name) => !NOT_ENTRIES.has(name) && !entries.has(name))
      .map((name) => `${name} in ${file}`),
  );
  assert.deepEqual(missing, []);
  for (const [name, file] of entries) {
    assert.doesNotThrow(() => read(file), `${name}: ${file} does not exist`);
    if (/^[A-Z]/.test(name) && file.endsWith(".tsx") && file.startsWith(EDITORIAL)) assert.match(read(file), new RegExp(`export function ${name}\\b`), `${file} does not export ${name}`);
  }
});
