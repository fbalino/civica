/**
 * Order bugs that no single rule shows: a layer placed where element defaults
 * beat a library, and a responsive override that a later rule cancels.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import postcss, { type AtRule, type Declaration, type Rule } from "postcss";

const LAYERS = /@layer ([\w, ]+);/.exec(readFileSync("src/app/globals.css", "utf8"))?.[1].split(", ") ?? [];

test("library CSS beats element defaults and loses to every Civica class", () => {
  // Below `base`, our `a { color }` repainted the map's attribution links.
  assert.deepEqual(LAYERS, ["reset", "base", "vendor", "shells", "primitives", "features", "routes"]);
});

/** Declarations inside `@media` that a later plain rule for the same selector resets. */
function cancelledOverrides(css: string): string[] {
  const conditional: { selector: string; prop: string }[] = [];
  const cancelled: string[] = [];
  postcss.parse(css).walkRules((rule: Rule) => {
    const inMedia = rule.parent?.type === "atrule" && (rule.parent as AtRule).name === "media";
    for (const selector of rule.selectors) {
      rule.each((node) => {
        if (node.type !== "decl" || (node as Declaration).important) return;
        const { prop } = node as Declaration;
        if (inMedia) {
          conditional.push({ selector, prop });
          return;
        }
        for (const override of conditional) {
          if (override.selector !== selector) continue;
          if (override.prop === prop || override.prop.startsWith(`${prop}-`)) cancelled.push(`${selector} { ${override.prop} }`);
        }
      });
    }
  });
  return cancelled;
}

/** The value an element with these classes gets from the global sheets' plain class rules. */
function resolved(classes: string[], prop: string): string | undefined {
  const globals = readFileSync("src/app/globals.css", "utf8");
  const sheets = [...globals.matchAll(/@import "\.\/(styles\/[\w-]+\.css)" layer\((\w+)\)/g)]
    .map(([, file, layer]) => ({ file: `src/app/${file}`, rank: LAYERS.indexOf(layer) }))
    .sort((a, b) => a.rank - b.rank);
  let value: string | undefined;
  for (const { file } of sheets) {
    postcss.parse(readFileSync(file, "utf8")).each((node) => {
      if (node.type !== "rule" || !node.selectors.some((selector) => classes.some((name) => selector === `.${name}`))) return;
      node.each((decl) => {
        if (decl.type === "decl" && (decl.prop === prop || prop.startsWith(`${decl.prop}-`))) value = decl.value;
      });
    });
  }
  return value;
}

test("a menu label with its own page sits against its chevron", () => {
  // The link carries both classes; `.tab-nav`'s padding must not win.
  assert.equal(resolved(["tab-nav", "nav-dropdown-link"], "padding-inline-end"), "var(--space-1)");
});

test("the scan sees a cancelled override and accepts the right order", () => {
  const phone = "@media (max-width: 768px) { .a { margin-left: 0; } }";
  assert.deepEqual(cancelledOverrides(`${phone} .a { margin: 40px; }`), [".a { margin-left }"]);
  assert.deepEqual(cancelledOverrides(`.a { margin: 40px; } ${phone}`), []);
});

test("no stylesheet cancels its own responsive override", () => {
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "src/**/*.css"], { encoding: "utf8" });
  const cancelled = files
    .split("\n")
    .filter(Boolean)
    .flatMap((file) => cancelledOverrides(readFileSync(file, "utf8")).map((override) => `${file}: ${override}`));
  assert.deepEqual(cancelled, []);
});
