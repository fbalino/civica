import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { EDITORIAL_NAV_ITEMS } from "../editorialNavItems";
import { EXPLORE_NAV_ITEMS, MORE_NAV_ITEMS, PRIMARY_NAV_ITEMS } from "../exploreNavItems";
import { INDEX_NAV_ITEMS } from "../indexNavItems";
import { METHODOLOGY_NAV_ITEMS } from "../methodologyNavItems";

/**
 * EXP-018: the header menus (`NavLinks.tsx`) and the phone menu
 * (`MobileNav.tsx`) offer the same destinations, because both render the same
 * lists. These checks fail when a list is malformed, when a surface stops
 * reading one, or when a destination is typed into a component again.
 */
const source = (file: string) => readFileSync(join(process.cwd(), "src/components", file), "utf8");
const header = source("NavLinks.tsx");
const phone = source("MobileNav.tsx");
const footer = source("SiteFooter.tsx");

const LISTS = {
  EXPLORE_NAV_ITEMS,
  INDEX_NAV_ITEMS,
  METHODOLOGY_NAV_ITEMS,
  EDITORIAL_NAV_ITEMS,
};

/** Rendered whole: mapped over, or passed on as a prop or a list entry. */
const renders = (src: string, list: string) =>
  new RegExp(`\\b${list}\\.map\\(|=\\{\\s*${list}\\s*\\}|\\bitems:\\s*${list}\\b`).test(src);
const imports = (src: string, list: string) =>
  new RegExp(`import\\s*\\{[^}]*\\b${list}\\b[^}]*\\}\\s*from\\s*"@/components/\\w+NavItems"`).test(src);

test("every destination list has unique internal routes and labels", () => {
  for (const [name, items] of Object.entries(LISTS)) {
    const hrefs = items.map((item) => item.href);
    assert.ok(hrefs.length > 0, name);
    assert.equal(new Set(hrefs).size, hrefs.length, `${name} repeats a route`);
    for (const item of items) {
      assert.match(item.href, /^\/(?!\/)/, `${name}: the menus open every link in place, so routes must be internal`);
      assert.notEqual(item.label.trim(), "", `${name}: ${item.href} has no label`);
    }
  }
});

test("the header's visible links and its More menu add up to what the phone lists", () => {
  assert.deepEqual(
    new Set([...PRIMARY_NAV_ITEMS, ...MORE_NAV_ITEMS].map((item) => item.href)),
    new Set(EXPLORE_NAV_ITEMS.map((item) => item.href)),
  );
});

test("both surfaces import and render the shared lists whole", () => {
  const lists = {
    "NavLinks.tsx": [header, ["PRIMARY_NAV_ITEMS", "MORE_NAV_ITEMS", "INDEX_NAV_ITEMS", "METHODOLOGY_NAV_ITEMS", "EDITORIAL_NAV_ITEMS"]],
    "MobileNav.tsx": [phone, ["PRIMARY_NAV_ITEMS", "MORE_NAV_ITEMS", "INDEX_NAV_ITEMS", "METHODOLOGY_NAV_ITEMS", "EDITORIAL_NAV_ITEMS"]],
  } as const;
  for (const [file, [src, names]] of Object.entries(lists)) {
    for (const name of names) {
      assert.ok(imports(src, name), `${file} must import ${name}`);
      assert.ok(renders(src, name), `${file} must render ${name} whole`);
    }
  }
});

test("the phone lists come in the header's order, under the header's names", () => {
  const order = (src: string) => [...src.matchAll(/=\{(\w+_NAV_ITEMS)\}/g)].map((match) => match[1]);
  assert.deepEqual(order(phone).slice(1), order(header));
  const titles = [...phone.matchAll(/<MenuSection title="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(titles, [...header.matchAll(/<NavDropdown label="([^"]+)"/g)].map((match) => match[1]));
});

test("neither surface types a shared destination or overrides a link's name", () => {
  const shared = new Set(Object.values(LISTS).flatMap((items) => items.map((item) => item.href)));
  for (const [file, src] of [["NavLinks.tsx", header], ["MobileNav.tsx", phone]] as const) {
    // A menu's own label links to its section, which its list may start with.
    const links = src.replace(/<NavDropdown\b[^>]*>/g, "");
    const typed = [...links.matchAll(/href(?::\s*|=\{?)"([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(typed.filter((href) => shared.has(href)), [], file);
    assert.doesNotMatch(src, /<IntentLink[^>]*aria-label/, `${file}: a link is named by its text`);
  }
});

test("the footer's status page link opens safely in a new tab", () => {
  assert.match(footer, /https:\/\/statuspage\.incident\.io\/civica-atlas/);
  assert.match(footer, /target="_blank"/);
  assert.match(footer, /rel="noopener noreferrer"/);
});
