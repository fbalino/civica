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

test("library CSS beats element defaults and loses to every Civica class, and a press shows on all of them", () => {
  // Below `base`, our `a { color }` repainted the map's attribution links.
  assert.deepEqual(LAYERS, ["reset", "base", "vendor", "shells", "primitives", "features", "routes", "press"]);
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
