import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { readTokenModel, TOKEN_STYLESHEET } from "./token-model";

const ROOT = path.join(process.cwd(), "src");
const STACK_TOKENS = [
  "--z-base",
  "--z-rule",
  "--z-sticky",
  "--z-popover",
  "--z-tooltip",
  "--z-overlay",
  "--z-modal",
  "--z-toast",
];

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return target.includes(`${path.sep}lib${path.sep}api`)
        ? []
        : sourceFiles(target);
    }
    return /\.(?:css|ts|tsx)$/.test(entry.name) ? [target] : [];
  });
}

test("EXP-024: the shared layer scale is strictly ordered", () => {
  const { light } = readTokenModel(readFileSync(path.join(process.cwd(), TOKEN_STYLESHEET), "utf8"));
  const layers = [...light].filter(([name]) => name.startsWith("--z-"));
  assert.deepEqual(layers.map(([name]) => name), STACK_TOKENS);
  const values = layers.map(([, value]) => Number(value));
  assert.deepEqual([...new Set(values)].sort((a, b) => a - b), values);
});

test("EXP-024: a script never writes a layer as a number", () => {
  // Stylesheets and style props are checked by the token gate, rule "raw-layer".
  const rawLayers = sourceFiles(ROOT)
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/zIndex\s*:\s*([1-9]\d*)/g)].map((match) => `${path.relative(process.cwd(), file)}: ${match[0]}`),
    );
  assert.deepEqual(rawLayers, []);
});

test("EXP-024: representative layers bind to their documented roles", () => {
  const requiredBindings = [
    ["src/app/styles/chrome.css", "z-index: var(--z-sticky)"],
    ["src/app/styles/floating.css", "z-index: var(--z-overlay)"],
    ["src/app/styles/floating.css", "z-index: var(--z-modal)"],
    ["src/app/styles/floating.css", "z-index: var(--z-overlay)"],
    ["src/app/styles/floating.css", "z-index: var(--z-modal)"],
  ] as const;

  for (const [relativePath, binding] of requiredBindings) {
    const source = readFileSync(path.join(process.cwd(), relativePath), "utf8");
    assert.match(source, new RegExp(binding.replaceAll("(", "\\(").replaceAll(")", "\\)")));
  }

  const tooltipStyles = readFileSync(
    path.join(ROOT, "app/styles/floating.css"),
    "utf8",
  );
  assert.match(
    tooltipStyles,
    /\.tooltip\s*\{[^}]*z-index:\s*var\(--z-tooltip\)/,
  );
});
